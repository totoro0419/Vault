import { adaptContent, books, makeSearchIndex, modes } from './catalog.js';
import { indexClassification } from './classification.js';
import { defaults, emptyState, openStore, palettes, readBackup } from './store.js';
import { advance, begin, nextRound, pickStudyWords, prompts, refreshSession, roundRecord, studyScope } from './study.js';
import {
  bookmarks, bookPage, bookRange, detailUrl, home, library, missing, records, resultView, review,
  searchView, sessionView, settings, studySetup, url, voiceSelect, word, wordList, semanticView,
} from './views.js';

const main = document.querySelector('main');
const status = document.querySelector('#status');
const nav = document.querySelector('.global-nav');
const root = document.documentElement;
const measureBottom = () => {
  const dock = main.querySelector('.bottom-controls') || nav;
  const height = getComputedStyle(dock).position === 'fixed' ? dock.getBoundingClientRect().height : 0;
  root.style.setProperty('--bottom-height',height + 'px');
};
const bottomObserver = new ResizeObserver(measureBottom);
const isFixture = Boolean(document.body.dataset.fixture);
const supportsSpeech = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
const broadcast = 'BroadcastChannel' in window ? new BroadcastChannel(`vault:${location.pathname.replace(/index\.html$/, '')}:${isFixture}`) : null;
const byId = new Map();
let catalog, lessons, store, state, sources, version, index, classification;
let current, readingTimer, statusTimer, formTimer, updateAvailable, worker, installEvent;
let offline = 'オフライン教材を確認しています…';
let touch;

history.scrollRestoration = 'manual';

const routes = {
  home, library, semantic: semanticView, book: (c) => bookPage(c,c.parts[0]),
  words: (c) => wordList(c,c.parts[0]), word: (c) => word(c,byId.get(c.wordId)),
  search: searchView, study: studySetup, session: sessionView, result: resultView,
  review, records, bookmarks, settings,
};
const navGroup = { semantic:'library',book:'library',words:'library',word:'library',session:'study',result:'study',bookmarks:'review' };
const navTargets = document.querySelectorAll('[data-nav]');
const routeNames = { semantic:'意味分類',home:'英単語帳',library:'教材目次',book:'教材目次',words:'単語一覧',study:'学習条件',
  session:'暗記・テスト',result:'学習結果',review:'復習・周回',search:'検索',records:'学習記録',bookmarks:'ブックマーク',settings:'設定' };

function readRoute() {
  const [path, query] = (location.hash.startsWith('#/') ? location.hash.slice(2) : 'home').split('?');
  const [name, ...parts] = path.split('/');
  const wordId = name === 'word' ? `${parts[0]}:${Number(parts[1])}` : null;
  return { name: name || 'home', parts, wordId, params: Object.fromEntries(new URLSearchParams(query)) };
}

function note(message) {
  clearTimeout(statusTimer);
  status.textContent = message;
  status.classList.add('visible');
  statusTimer = setTimeout(() => { status.classList.remove('visible'); status.textContent = ''; }, 3600);
}

function errorMessage(error, fallback = '保存できませんでした。端末の空き容量やブラウザー設定を確認してください。') {
  if (error?.name === 'QuotaExceededError') return '端末の保存容量が不足しています。';
  return fallback;
}

async function change(mutator, options = {}) {
  const route = current;
  try {
    state = await store.update(mutator);
  } catch (error) {
    note(errorMessage(error));
    return false;
  }
  broadcast?.postMessage(state.updated);
  applyAppearance();
  if (options.render !== false || (options.followRoute && route !== current)) render({ keep: true });
  return true;
}

function appearance(prefs) {
  const style = document.documentElement.style;
  for (const [key,value] of Object.entries(prefs.colors)) style.setProperty('--' + key, value);
  style.setProperty('--size', prefs.size + 'px');
  style.setProperty('--leading', prefs.leading);
  document.documentElement.dataset.theme = prefs.theme;
  document.documentElement.style.colorScheme = prefs.theme === 'dark' ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = prefs.colors.bg;
  const feedback = document.querySelector('#contrast-feedback');
  if (feedback) {
    const lightness = (hex) => hex.match(/[\da-f]{2}/gi).map((s) => {
      const x = Number.parseInt(s,16)/255;
      return x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4;
    }).reduce((sum,x,i) => sum + x*[.2126,.7152,.0722][i],0);
    const background = lightness(prefs.colors.bg);
    const low = ['text','muted','highlight','accent'].some((key) => {
      const color = lightness(prefs.colors[key]);
      return (Math.max(color,background)+.05)/(Math.min(color,background)+.05) < 4.5;
    });
    feedback.textContent = low ? '背景と一部の文字色が近く、読みにくい場合があります。' : '';
  }
}

function applyAppearance() {
  appearance(state.prefs);
}

function voices() {
  return supportsSpeech ? speechSynthesis.getVoices().filter((voice) => /^en(?:-|_|\b)/i.test(voice.lang)) : [];
}

function browseRoute({name,params}) {
  if (['home','library'].includes(name) && ['semantic','number'].includes(params.view)) return params.view;
  if (name === 'semantic') return 'semantic';
  if (['book','words'].includes(name)) return 'number';
}

function context() {
  const view = browseRoute(current);
  const displayState = view ? { ...state,prefs:{ ...state.prefs,browse:view } } : state;
  return { ...current, catalog, lessons, byId, state:displayState, sources, version, classification, speech:supportsSpeech, voices:voices(),
    offline, canUpdate:Boolean(worker), install:Boolean(installEvent), searchIndex:() => index ??= makeSearchIndex(catalog,lessons) };
}

function focusAfterPaint(target, preventScroll = true) {
  if (target) target.focus({ preventScroll });
}

function render({ keep = false, focus = false } = {}) {
  const y = scrollY;
  const hadFocus = main.contains(document.activeElement) ? document.activeElement : null;
  const savedSideScroll = keep ? main.querySelector('.detail-side')?.scrollTop : undefined;
  const closed = keep && current.name === 'word' ? [...main.querySelectorAll('.sense')].map((el) => !el.open) : [];
  const masks = keep && current.name === 'word' ? [...main.querySelectorAll('.mask')].map((el) => el.getAttribute('aria-pressed') === 'true') : [];
  const fn = Object.hasOwn(routes,current.name) ? routes[current.name] : () => missing();
  main.innerHTML = (isFixture ? '<p class="fixture-banner">動作検証用教材</p>' : '') + fn(context());
  for (const [i,el] of [...main.querySelectorAll('.sense')].entries()) if (closed[i]) el.open = false;
  for (const [i,el] of [...main.querySelectorAll('.mask')].entries()) if (masks[i]) revealHighlight(el,true);
  main.removeAttribute('aria-busy');
  const dock = main.querySelector('.bottom-controls');
  document.body.classList.toggle('has-bottom-controls',Boolean(dock));
  bottomObserver.disconnect();
  bottomObserver.observe(dock || nav);
  measureBottom();
  const readingBook = byId.get(current.wordId || state.reading)?.book || 'main';
  const book = Object.hasOwn(books,current.parts[0]) && ['book','words'].includes(current.name)
    ? current.parts[0] : readingBook;
  const last = byId.get(state.readByBook?.[book] || state.reading);
  const range = bookRange(book,last?.book === book ? last.number : 1);
  nav.querySelector('[data-nav=library]').href = (browseRoute(current) || state.prefs.browse) === 'number'
    ? url('words/' + book,range) : url('semantic');
  const group = navGroup[current.name] || current.name;
  navTargets.forEach((item) => {
    if (item.dataset.nav === group) item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  });
  const title = byId.get(current.wordId)?.headword || routeNames[current.name] || 'Vault';
  document.title = `${title} — Vault`;
  applyAppearance();
  if (current.name === 'study') updateEligibility();
  if (keep) {
    const side = main.querySelector('.detail-side');
    if (side && savedSideScroll != null) side.scrollTop = savedSideScroll;
    scrollTo(0,y);
    if (hadFocus) restoreFocus(hadFocus);
    return;
  }

  if (current.name === 'settings' && /^[a-z]+$/.test(current.params.section || '')) {
    const el = document.getElementById('settings-' + current.params.section);
    if (el) {
      el.scrollIntoView();
      focusAfterPaint(el);
      return;
    }
  }
  if (['words','semantic'].includes(current.name) && current.params.at) {
    const id = current.name === 'words' ? current.parts[0] + ':' + Number(current.params.at) : current.params.at;
    const row = [...main.querySelectorAll('[data-word-link]')].find((el) => el.dataset.wordLink === id);
    if (row) {
      row.scrollIntoView({ block:'center' });
      focusAfterPaint(row);
      return;
    }
  }
  if (current.name === 'search' || current.name === 'bookmarks') {
    focusAfterPaint(main.querySelector('input[type=search]'));
  } else if (focus) {
    focusAfterPaint(main);
  }
  if (byId.has(current.wordId)) {
    scrollTo(0,state.positions[current.wordId] || 0);
    const side = main.querySelector('.detail-side');
    const active = side.querySelector('.current');
    if (active) side.scrollTop = active.offsetTop - 130;
  } else {
    scrollTo(0,0);
  }
}

function restoreFocus(old) {
  if (!old) return;
  const candidates = main.querySelectorAll('button,select,input,a');
  const match = [...candidates].find((candidate) => {
    if (candidate.tagName !== old.tagName) return false;
    if (old.id) return candidate.id === old.id;
    if (old.name) return candidate.name === old.name && candidate.value === old.value;
    if (old.dataset.action) return candidate.dataset.action === old.dataset.action &&
      ['id','level','theme','section'].every((key) => candidate.dataset[key] === old.dataset[key]);
    return candidate.getAttribute('href') === old.getAttribute('href');
  });
  focusAfterPaint(match);
}

function savePosition(id, y) {
  if (!id || !byId.has(id)) return;
  void change((draft) => {
    if (y > 0) draft.positions[id] = Math.round(y);
    else delete draft.positions[id];
    return draft;
  }, { render:false });
}

function go(path, params) {
  const target = url(path,params);
  if (location.hash !== target) location.hash = target;
}

function handleRoute() {
  if (!state) return;
  clearTimeout(readingTimer);
  const next = readRoute();
  const previous = current;
  const same = previous?.name === next.name && previous?.parts.join('/') === next.parts.join('/');
  if (previous?.wordId && previous.wordId !== next.wordId) savePosition(previous.wordId,scrollY);
  current = next;
  const entry = byId.get(next.wordId);
  const view = browseRoute(next);
  const requested = next.params.category;
  const scope = classification.nodes.get(requested) || classification.display.get(requested);
  const semantic = entry && (requested === 'all' || scope?.words.includes(entry));
  const readingContext = entry ? {
    view:semantic ? 'semantic' : 'number',
    params:Object.fromEntries(Object.entries(next.params).filter(([key]) =>
      (key === 'category' && semantic) || ['from','to','order','level','hide','bounded'].includes(key))),
  } : null;
  const changedReading = entry && (state.reading !== entry.id ||
    JSON.stringify(state.readingContext) !== JSON.stringify(readingContext));
  if (changedReading || (view && view !== (state.prefs.browse || defaults.browse))) {
    void change(draft => {
      if (view) draft.prefs.browse = view;
      if (changedReading) {
        draft.readByBook ||= {};
        const last = byId.get(draft.reading);
        if (last) draft.readByBook[last.book] ||= last.id;
        draft.readByBook[entry.book] = entry.id;
        draft.reading = entry.id;
        draft.readingContext = readingContext;
      }
      return draft;
    },{ render:false });
  }
  const searchEdit = (next.name === 'search' || next.name === 'bookmarks') && same;
  if (searchEdit) {
    const old = main.querySelector('[type=search]');
    const caret = [old?.selectionStart, old?.selectionEnd];
    const active = document.activeElement === old;
    render();
    if (active && caret[0] != null) main.querySelector('[type=search]')?.setSelectionRange(...caret);
  } else {
    const filter = same && next.name === 'words' && document.activeElement.closest('[data-form=list]') ? document.activeElement : null;
    render({ focus:true });
    if (filter) restoreFocus(filter);
  }
}

function setProgress(draft,id,key,value) {
  const item = draft.progress[id] ||= { level:'new',bookmarked:false };
  item[key] = value;
  item.updated = new Date().toISOString();
}

function getStudyConditions(form) {
  const data = new FormData(form);
  const inputs = Object.fromEntries(data);
  const level = inputs.level;
  const book = Object.hasOwn(books,inputs.scope) ? inputs.scope : '';
  return {
    book, from:book ? Number(inputs.from) : 1, to:book ? Number(inputs.to) : books.main.count, order:inputs.order,
    ...(book ? {} : {category:inputs.scope}),
    level:['weak','notLearned'].includes(level) ? '' : level, bookmarked:Boolean(inputs.saved), mode:inputs.mode,
    only:level === 'weak' ? ['unsure','missed'] : level === 'notLearned' ? ['new','unsure','missed'] : null,
    sheetFields:data.getAll('sheetFields'), narrowRounds:Boolean(inputs.narrow),
  };
}

function updateEligibility() {
  const form = main.querySelector('[data-form=study]');
  if (!form) return;
  const conditions = getStudyConditions(form);
  const valid = form.checkValidity() && conditions.to >= conditions.from;
  const count = valid ? pickStudyWords(catalog,lessons,state.progress,conditions,classification).length : 0;
  const scoped = valid ? studyScope(catalog,classification,conditions) : [];
  const unfinished = scoped.filter(({ id }) => !prompts(lessons.get(id),conditions.mode,conditions.sheetFields).length).length;
  form.querySelector('#eligible').textContent = valid
    ? `出題可能 ${count} 語${unfinished ? ` · この形式の教材なし ${unfinished} 語` : ''}`
    : '開始・終了番号と出題形式を確認してください。';
  form.querySelector('button[type=submit]').disabled = count < 1;
}

function formError(form,message) {
  form.querySelector('.form-error').textContent = message;
}

async function submit(event) {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  const id = form.dataset.form;
  const data = new FormData(form);
  const values = Object.fromEntries(data);
  const book = form.dataset.book;
  const path = form.dataset.path;
  if (id === 'range') {
    if (Number(values.from) > Number(values.to)) return formError(form,'終了番号は開始番号以上にしてください。');
    if (event.submitter?.value === 'study') return go('study',{ book,...values });
    return go('words/' + book,values);
  }
  if (id === 'jump') {
    const target = byId.get(book + ':' + Number(values.number));
    if (target) {
      const { page,at,...params } = current.params;
      if (target.number < Number(params.from) || target.number > Number(params.to)) {
        Object.assign(params,bookRange(book,target.number));
      }
      go(`word/${target.book}/${target.number}`,params);
    }
    return;
  }
  if (id === 'search') return go(path,values);
  if (id === 'list') {
    const { range,...filters } = values;
    const [from,to] = range.split(':');
    return go(path,{ ...filters,from,to });
  }
  if (id === 'review') {
    const {scope,kind,previous,from,to} = values;
    return go(id,Object.hasOwn(books,scope) ? {kind,book:scope,...(previous === scope ? {from,to} : {})} : {kind,category:scope});
  }
  if (id === 'page') return go(path,{ ...current.params,...values });
  if (id !== 'study') return;

  const conditions = getStudyConditions(form);
  if (conditions.from > conditions.to) return formError(form,'終了番号は開始番号以上にしてください。');
  const ids = pickStudyWords(catalog,lessons,state.progress,conditions,classification);
  if (!ids.length) return formError(form,'出題できる単語がありません。条件を変更してください。');
  const prior = state.session;
  if (prior && !prior.finished && !confirm('中断した学習を終了し、新しい学習を始めますか？ 評価済みの単語の状態は保存されます。')) return;
  const success = await change((draft) => {
    if (draft.session?.id !== prior?.id) throw new Error('別のタブでセッションが変更されました。');
    draft.session = begin(conditions,ids);
    return draft;
  },{ render:false });
  if (success) go('session');
}

async function changeInput(event) {
  const target = event.target;
  const { name,value,checked } = target;
  if (target.dataset.submit !== undefined) {
    target.form.requestSubmit();
    return;
  }
  if (target.form?.dataset.form === 'study') {
    if (name === 'scope') {
      const numbered = Object.hasOwn(books,value);
      const range = target.form.querySelector('[data-number-range]');
      range.hidden = !numbered;
      range.querySelector('fieldset').disabled = !numbered;
      if (numbered) {
        const { from,to } = target.form.elements;
        const max = books[value].count;
        from.max = to.max = max;
        from.value = 1;
        to.value = max;
      }
      if (!state.prefs.order) target.form.elements.order.value = numbered ? 'number' : 'semantic';
    }
    updateEligibility();
    return;
  }
  if (name === 'jump-section') {
    const destination = document.getElementById('section-' + value);
    if (destination) {
      target.value = '';
      destination.scrollIntoView();
      focusAfterPaint(destination);
    }
    return;
  }
  if (name === 'word-level') {
    await change((draft) => { setProgress(draft,target.dataset.id,'level',value); return draft; },{ render:false });
    return;
  }
  if (target.id === 'restore-file') {
    const file = target.files[0];
    target.value = '';
    if (file) await restore(file);
    return;
  }
  if (target.dataset.hex || target.dataset.color) {
    const key = target.dataset.hex || target.dataset.color;
    const normalized = validHex(value);
    if (!normalized) {
      target.value = state.prefs.colors[key];
      applyAppearance();
      note('HEXは # から始まる6桁の色で入力してください。');
      return;
    }
    const selector = target.dataset.hex ? 'color' : 'hex';
    main.querySelector(`[data-${selector}="${key}"]`).value = normalized;
    target.value = normalized;
    await pref((p) => { p.colors[key] = normalized; },false);
    return;
  }
  if (target.dataset.slider) {
    const key = target.dataset.slider;
    await pref((p) => { p[key] = Number(value); },false);
    return;
  }

  const keys = { 'pref-mode':'mode','pref-order':'order','pref-narrow':'narrowRounds',sheet:'sheet',voice:'voice' };
  if (Object.hasOwn(keys,name)) {
    await pref((p) => { p[keys[name]] = target.type === 'checkbox' ? checked : value; },false);
  }
  if (name === 'section' || name === 'sheet-field') {
    const key = name === 'section' ? 'sections' : 'sheetFields';
    await pref((p) => { p[key] = checked ? [...new Set([...p[key],value])] : p[key].filter((item) => item !== value); },false);
  }
}

async function pref(edit, renderNow = true) {
  return change((draft) => { edit(draft.prefs); return draft; },{ render:renderNow, followRoute:true });
}

function validHex(value) {
  const digits = value.trim().replace(/^#/,'');
  return /^[\da-f]{6}$/i.test(digits) ? '#' + digits.toLowerCase() : '';
}

function input(event) {
  const target = event.target;
  if (target.form?.dataset.form === 'study') updateEligibility();
  if (target.name === 'q' && target.form?.dataset.path === 'search' && !event.isComposing) {
    clearTimeout(formTimer);
    formTimer = setTimeout(() => { if (target.isConnected) target.form.requestSubmit(); },240);
  }
  const key = target.dataset.hex || target.dataset.color;
  if (key) {
    const value = validHex(target.value);
    if (!value) return;
    const selector = target.dataset.hex ? 'color' : 'hex';
    main.querySelector(`[data-${selector}="${key}"]`).value = value;
    appearance({ ...state.prefs,colors:{ ...state.prefs.colors,[key]:value } });
  }
  if (target.dataset.slider) {
    const key = target.dataset.slider;
    const value = Number(target.value);
    const unit = { size:'px',speed:'×' };
    main.querySelector(`[data-output="${key}"]`).value = value + (unit[key] || '');
    appearance({ ...state.prefs,[key]:value });
  }
}

function revealHighlight(el,on) {
  el.setAttribute('aria-pressed',String(on));
  el.setAttribute('aria-label',on ? '強調箇所を隠す' : '強調箇所を表示');
  el.firstElementChild.setAttribute('aria-hidden',String(!on));
}

function speech(text) {
  if (!supportsSpeech || !text) return;
  const utterance = new SpeechSynthesisUtterance(text);
  const selected = voices().find((voice) => voice.voiceURI === state.prefs.voice);
  utterance.lang = selected?.lang || 'en-US';
  utterance.rate = state.prefs.speed;
  if (selected) utterance.voice = selected;
  utterance.onerror = (event) => {
    if (!['interrupted','canceled'].includes(event.error)) note('この端末では英語の読み上げを再生できませんでした。');
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

function sameCard(a,b) {
  return a && b && a.id === b.id && a.round === b.round && a.card === b.card && a.ratings.length === b.ratings.length;
}

async function rate(level) {
  const prior = state.session;
  if (!prior?.revealed || prior.finished) return;
  const count = prompts(lessons.get(prior.queue[prior.ratings.length]),prior.conditions.mode,prior.conditions.sheetFields).length;
  if (!count) return;
  const success = await change((draft) => {
    if (!sameCard(draft.session,prior) || !draft.session.revealed || draft.session.finished) return draft;
    const { session,rating } = advance(draft.session,level,count);
    draft.session = session;
    if (rating) setProgress(draft,rating.id,'level',rating.level);
    if (session.finished) draft.history.push(roundRecord(session));
    return draft;
  },{ render:false });
  if (!success || current.name !== 'session') return;
  if (state.session.finished) go('result');
  else {
    render({ focus:true });
    focusAfterPaint(document.querySelector('#show-answer'));
  }
}

async function repeat(all) {
  const prior = state.session;
  if (!prior?.finished) return;
  const session = nextRound(prior,all,lessons);
  if (!session) return;
  const success = await change((draft) => {
    if (sameCard(draft.session,prior) && draft.session.finished) draft.session = session;
    return draft;
  },{ render:false });
  if (success) go('session');
}

async function exportBackup() {
  try {
    const snapshot = await store.read();
    const blob = new Blob([JSON.stringify({ vaultBackup:1, exported:new Date().toISOString(), data:snapshot },null,2)],
      { type:'application/json' });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = `Vault-${new Date().toISOString().slice(0,10)}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(href),5000);
  } catch (error) {
    note(errorMessage(error,'バックアップを書き出せませんでした。'));
  }
}

function reconcileSession(draft) {
  const resumed = refreshSession(draft.session,lessons);
  if (resumed && resumed !== draft.session && resumed.finished) draft.history.push(roundRecord(resumed));
  draft.session = resumed;
  return draft;
}

async function restore(file) {
  let snapshot;
  try {
    snapshot = readBackup(JSON.parse(await file.text()));
  } catch {
    note('このファイルは有効なVaultバックアップではありません。');
    return;
  }
  if (!confirm('現在の学習記録・設定を、このバックアップの内容に置き換えますか？')) return;
  if (await change(() => reconcileSession(snapshot))) note('バックアップを復元しました。');
}

async function action(event) {
  if (event.target.closest('.skip')) {
    event.preventDefault();
    focusAfterPaint(main,false);
    return;
  }
  const el = event.target.closest('[data-action]');
  if (!el || el.disabled || !state) return;
  const { action:kind, id, level, theme, text, section } = el.dataset;
  switch (kind) {
    case 'bookmark':
      await change((draft) => {
        setProgress(draft,id,'bookmarked',!draft.progress[id]?.bookmarked);
        return draft;
      });
      break;
    case 'toggle-sheet':
      await pref((p) => { p.sheet = !p.sheet; });
      break;
    case 'reveal-highlight':
      revealHighlight(el,el.getAttribute('aria-pressed') !== 'true');
      break;
    case 'speak': speech(text); break;
    case 'settings-section': {
      const panel = document.getElementById('settings-' + section);
      panel.scrollIntoView();
      focusAfterPaint(panel);
      break;
    }
    case 'preset':
      await pref((p) => { p.theme = theme; p.colors = { ...palettes[theme] }; });
      break;
    case 'reset-appearance':
      await pref((p) => { for (const key of ['theme','colors','size','leading']) p[key] = structuredClone(defaults[key]); });
      break;
    case 'show-answer': {
      const prior = state.session;
      await change((draft) => {
        if (sameCard(draft.session,prior)) draft.session.revealed = true;
        return draft;
      });
      focusAfterPaint(document.querySelector('#quiz-answer'),false);
      break;
    }
    case 'rate': await rate(level); break;
    case 'repeat-weak': await repeat(false); break;
    case 'repeat-all': await repeat(true); break;
    case 'next-round': await repeat(!state.session.conditions.narrowRounds); break;
    case 'export': await exportBackup(); break;
    case 'restore': document.querySelector('#restore-file').click(); break;
    case 'reset-prefs':
      if (confirm('配色・教材表示・学習などの設定を初期値に戻しますか？')) {
        if (await change((draft) => { draft.prefs = structuredClone(defaults); return draft; })) note('設定を初期化しました。');
      }
      break;
    case 'reset-all':
      if (confirm('この端末の学習記録、ブックマーク、再開位置、設定をすべて削除しますか？')) {
        if (await change(emptyState)) note('学習データと設定を初期化しました。');
      }
      break;
    case 'update-app': await updateApp(); break;
    case 'install':
      try { await installEvent?.prompt(); }
      catch { note('ブラウザーのメニューからVaultをインストールできます。'); }
      installEvent = null;
      if (current.name === 'settings') render({ keep:true });
      break;
  }
}

function setOffline(message) {
  offline = message;
  const el = document.querySelector('#offline-state');
  if (el) el.textContent = message;
}

async function setupWorker() {
  if (!('serviceWorker' in navigator)) {
    setOffline('このブラウザーではオフライン保存を利用できません。');
    return;
  }
  try {
    worker = await navigator.serviceWorker.register(new URL('../../sw.js',import.meta.url),{ updateViaCache:'none' });
    const update = main.querySelector('[data-action=update-app]');
    if (update) update.disabled = false;
    const refreshStatus = () => {
      updateAvailable = worker.waiting;
      if (updateAvailable && navigator.serviceWorker.controller) setOffline('新しい版を取得済みです。更新を確認すると切り替えられます。');
      else if (navigator.serviceWorker.controller) setOffline('オフラインで起動し、取得済みの教材を利用できます。');
    };
    const watch = (candidate) => candidate?.addEventListener('statechange',() => {
      refreshStatus();
      if (candidate.state === 'redundant' && !worker.waiting) {
        setOffline(navigator.serviceWorker.controller
          ? '更新を取得できませんでした。保存済みの版を利用できます。'
          : 'オフライン保存を完了できませんでした。オンラインで更新を確認してください。');
      }
    });
    navigator.serviceWorker.addEventListener('controllerchange',refreshStatus);
    worker.addEventListener('updatefound',() => watch(worker.installing));
    watch(worker.installing);
    refreshStatus();
    if (worker.active && !navigator.serviceWorker.controller) {
      setOffline('オフライン保存済みです。このページを開き直すと利用できます。');
    }
  } catch {
    setOffline('オフライン教材を準備できませんでした。');
  }
}

async function updateApp() {
  if (!worker) return;
  if (!navigator.onLine && !worker.waiting) return note('オンラインに接続してから更新してください。');
  if (!worker.waiting) {
    try {
      setOffline('最新版を確認しています…');
      await worker.update();
      const candidate = worker.installing;
      if (candidate) await new Promise((resolve) => {
        const done = () => {
          if (['installed','activated','redundant'].includes(candidate.state)) {
            candidate.removeEventListener('statechange',done);
            resolve();
          }
        };
        candidate.addEventListener('statechange',done);
        done();
      });
      if (candidate?.state === 'redundant' && !worker.waiting) {
        setOffline('更新を取得できませんでした。保存済みの版を利用できます。');
        return;
      }
    } catch {
      setOffline('更新を確認できませんでした。');
      return;
    }
  }
  const waiting = worker.waiting || updateAvailable;
  if (!waiting) {
    setOffline(navigator.serviceWorker.controller ? '最新の教材を保存済みです。' : 'オフライン教材を準備しています…');
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange',() => location.reload(),{ once:true });
  waiting.postMessage('activate');
}

function attachEvents() {
  window.addEventListener('hashchange',handleRoute);
  const viewport = window.visualViewport;
  function updateViewport() {
    if (!viewport) return;
    const editing = document.activeElement?.matches('input:not([type=checkbox],[type=radio],[type=range]),textarea');
    const keyboard = editing && innerHeight - viewport.height > 120 && viewport.scale < 1.1;
    root.classList.toggle('keyboard-open',Boolean(keyboard));
    measureBottom();
  }
  viewport?.addEventListener('resize',updateViewport);
  document.addEventListener('focusin',(event) => {
    updateViewport();
    const target = event.target;
    if (!main.contains(target) || target.closest('.bottom-controls') || !target.matches(':focus-visible')) return;
    const covered = Number.parseFloat(root.style.getPropertyValue('--bottom-height'));
    if (covered && target.getBoundingClientRect().bottom > innerHeight - covered) {
      target.scrollIntoView({ block:'nearest' });
    }
  });
  document.addEventListener('focusout',() => requestAnimationFrame(updateViewport));
  document.addEventListener('click',(e) => { void action(e); });
  main.addEventListener('submit',(e) => { void submit(e); });
  main.addEventListener('change',(e) => { void changeInput(e); });
  main.addEventListener('input',input);
  main.addEventListener('compositionend',input);
  window.addEventListener('scroll',() => {
    const wordId = current?.wordId;
    if (!wordId) return;
    clearTimeout(readingTimer);
    readingTimer = setTimeout(() => savePosition(wordId,scrollY),140);
  },{ passive:true });
  const flushReading = () => {
    clearTimeout(readingTimer);
    if (current?.wordId) savePosition(current.wordId,scrollY);
  };
  window.addEventListener('pagehide',flushReading);
  document.addEventListener('visibilitychange',() => { if (document.hidden) flushReading(); });
  document.addEventListener('keydown',(e) => {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing ||
        e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    if (e.key === '/') { e.preventDefault(); go('search'); }
    if (current.name === 'word' && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      const el = main.querySelector(e.key === 'ArrowLeft' ? '[data-neighbor=prev]' : '[data-neighbor=next]');
      if (el) { e.preventDefault(); el.click(); }
    }
  });
  main.addEventListener('touchstart',(e) => {
    const point = e.changedTouches[0];
    touch = e.touches.length === 1 && e.target.closest('.word-article') && !e.target.closest('button,a,input,select,summary')
      ? { x:point.clientX,y:point.clientY,id:point.identifier,at:performance.now() } : null;
  },{ passive:true });
  main.addEventListener('touchcancel',() => { touch = null; },{ passive:true });
  main.addEventListener('touchend',(e) => {
    if (!touch) return;
    const point = [...e.changedTouches].find((point) => point.identifier === touch.id);
    if (point) {
      const dx = point.clientX-touch.x, dy = point.clientY-touch.y;
      const selection = window.getSelection();
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy)*1.8 && performance.now()-touch.at < 650 &&
          (!selection || selection.isCollapsed)) {
        main.querySelector(dx < 0 ? '[data-neighbor=next]' : '[data-neighbor=prev]')?.click();
      }
    }
    touch = null;
  },{ passive:true });
  if (supportsSpeech) speechSynthesis.addEventListener('voiceschanged',() => {
    const el = document.querySelector('#voices');
    if (el) el.innerHTML = voiceSelect(voices(),state.prefs.voice);
  });
  if (broadcast) broadcast.onmessage = async (event) => {
    if (event.data <= state.updated) return;
    try {
      const newer = await store.read();
      if (newer.updated > state.updated) {
        state = newer;
        applyAppearance();
        if (!main.querySelector(':focus:is(input,select,textarea)')) render({ keep:true });
      }
    } catch {
      note('別のタブの変更を読み込めませんでした。');
    }
  };
}

window.addEventListener('beforeinstallprompt',(event) => {
  event.preventDefault();
  installEvent = event;
  if (current?.name === 'settings') render({ keep:true });
});
window.addEventListener('appinstalled',() => { installEvent = null; });

async function fetchAsset(path, responseType) {
  const response = await fetch(new URL('./data/' + path,import.meta.url));
  if (!response.ok) throw new Error('教材を読み込めませんでした。');
  return response[responseType]();
}

try {
  const [entries, pack, sourceText, opened, semanticTaxonomy] = await Promise.all([
    fetchAsset('catalog.json','json'), fetchAsset('lessons.json','json'), fetchAsset('SOURCES.md','text'), openStore(), fetchAsset('taxonomy.json','json'),
  ]);
  catalog = entries;
  classification = indexClassification(semanticTaxonomy,catalog);
  lessons = adaptContent(pack,catalog);
  version = pack.contentVersion === 'unreleased' ? '制作中' : pack.contentVersion;
  sources = sourceText;
  for (const item of entries) byId.set(item.id,item);
  store = opened;
  state = await store.read();
  if (refreshSession(state.session,lessons) !== state.session) {
    state = await store.update(reconcileSession);
    broadcast?.postMessage(state.updated);
  }
  current = readRoute();
  attachEvents();
  handleRoute();
  void setupWorker();
} catch (error) {
  main.removeAttribute('aria-busy');
  main.innerHTML = '<h1>Vaultを開けませんでした</h1><p class="notice">教材ファイルまたは保存領域を読み込めません。オンライン接続とブラウザーのストレージ設定を確認してから、再読み込みしてください。</p><button type="button" class="primary" id="retry">再読み込み</button>';
  main.querySelector('#retry').addEventListener('click',() => location.reload());
  console.error(error);
}
