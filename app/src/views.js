import { books, levels, modes, sectionLabels, normalize, plainText, segments, translations, search } from './catalog.js';
import { prompts } from './study.js';
import { palettes } from './store.js';

export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const n = (value) => value.toLocaleString('ja-JP');
const date = (value) => new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const num = (number) => String(number).padStart(4, '0');
const param = (params) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null));
  return query.size ? '?' + query : '';
};
export const url = (path, params = {}) => '#/' + path + param(params);
export const detailUrl = (entry, params = {}) => url(`word/${entry.book}/${entry.number}`, params);
const link = (path, label, { params, style = '' } = {}) => `<a class="${style}" href="${esc(url(path, params))}">${esc(label)}</a>`;
const button = (action, label, style = '', attrs = '') => `<button type="button" class="${style}" data-action="${action}" ${attrs}>${esc(label)}</button>`;
const checked = (value) => value ? ' checked' : '';
const selected = (value) => value ? ' selected' : '';
const press = (value) => `aria-pressed="${Boolean(value)}"`;
const checkbox = (name, label, value = name, on = false, attr = '') =>
  `<label class="check"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked(on)} ${attr}>${esc(label)}</label>`;
const select = (name, options, value, attr = '') =>
  `<select name="${name}" ${attr}>${Object.entries(options).map(([key, label]) =>
    `<option value="${esc(key)}"${selected(String(value) === key)}>${esc(label)}</option>`).join('')}</select>`;
const bookOptions = { '': '全教材', basic: books.basic.label, main: books.main.label };
const levelOptions = { '': 'すべて', ...levels };
const matchNames = ['完全一致', '前方一致', '部分一致'];
const empty = (message) => `<p class="notice">${esc(message)}</p>`;
const sectionTitle = (title, detail = '') => `<div class="rule-title"><h2>${esc(title)}</h2>${detail ? `<small>${esc(detail)}</small>` : ''}</div>`;
const title = (heading, label = '', extra = '') => `<div class="page-title"><div>${label ? `<p class="eyebrow">${esc(label)}</p>` : ''}<h1>${esc(heading)}</h1></div>${extra}</div>`;

function stats(catalog, progress, book) {
  const counts = { new: 0, learned: 0, unsure: 0, missed: 0 };
  for (const { id, book: group } of catalog) if (!book || group === book) counts[progress[id]?.level || 'new']++;
  return counts;
}
function meter(value, total, label) {
  return `<progress value="${value}" max="${total}" aria-label="${esc(label)}"></progress>`;
}

export function home(c) {
  const { catalog, state } = c;
  const last = c.byId.get(state.reading);
  const current = state.session;
  const learned = stats(catalog, state.progress).learned;
  return `<div class="home">
    ${title('英単語帳', 'VAULT VOCABULARY', `<p class="title-aside"><strong>${n(catalog.length)}</strong><span>収録語</span></p>`)}
    <div class="home-layout">
      <div>
        <section class="resume">
          <div><h2>${current && !current.finished ? '学習を再開' : '前回の学習'}</h2>
          ${current && !current.finished
            ? `<p>${esc(modes[current.conditions.mode])} <span>·</span> ${current.round}周目 <span>·</span> 残り${current.queue.length-current.ratings.length}語</p>`
            : last ? `<p>${books[last.book].label} <span>${num(last.number)}</span> <strong lang="en">${esc(last.headword)}</strong></p>`
              : '<p>目次から読み始める場所を選べます。</p>'}
          </div>
          ${current && !current.finished ? link('session', '再開する', { style: 'primary' }) :
            last ? `<a class="primary" href="${esc(detailUrl(last))}">続きを読む</a>` :
              link('library', '目次を開く', { style: 'primary' })}
        </section>
        <section class="book-section">${sectionTitle('教材を選ぶ', 'CONTENTS')}${volumes(c)}</section>
      </div>
      <aside class="home-aside">
        <section>
          ${sectionTitle('学習状況', 'PROGRESS')}
          <div class="total-stat"><span>習得済み</span><strong>${n(learned)}<small> / ${n(catalog.length)} 語</small></strong></div>
          ${meter(learned, catalog.length, '全教材の習得率')}
        </section>
        <section>${sectionTitle('学習メニュー', 'STUDY')}
          <div class="editorial-menu">
            ${link('study','暗記・テスト')}${link('review','復習・周回')}${link('bookmarks','ブックマーク')}${link('records','学習記録')}
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}

function volumes({ catalog, state }) {
  return `<div class="volumes">${Object.entries(books).map(([id, book], index) => {
    const { learned } = stats(catalog, state.progress, id);
    return `<a class="volume" href="${url('book/' + id)}">
      <span class="volume-index"><small>VOL.</small>0${index+1}</span>
      <span class="volume-name"><small>${book.english}</small><strong>${book.label}</strong></span>
      <span class="volume-progress"><span><strong>${n(book.count)}</strong> 語</span><span class="muted">習得 ${n(learned)} 語</span>${meter(learned, book.count, book.label + 'の習得率')}</span>
      <span class="chevron" aria-hidden="true"></span>
    </a>`;
  }).join('')}</div>`;
}

export function library(c) {
  return `${title('教材目次','CONTENTS')}${volumes(c)}`;
}

function rangeInputs(from, to, maximum) {
  return `<div class="range-inputs">
    <label>開始番号<input name="from" type="number" inputmode="numeric" min="1" max="${maximum}" value="${from}" required></label>
    <span aria-hidden="true">—</span>
    <label>終了番号<input name="to" type="number" inputmode="numeric" min="1" max="${maximum}" value="${to}" required></label>
  </div>`;
}
export function bookPage(c, book) {
  const { catalog, state } = c;
  const info = books[book];
  if (!Object.hasOwn(books,book)) return missing();
  const { learned } = stats(catalog, state.progress, book);
  const blocks = Array.from({ length: Math.ceil(info.count / 100) }, (_, i) => {
    const from = i * 100 + 1, to = Math.min(info.count, from + 99);
    const count = catalog.slice(book === 'basic' ? from - 1 : books.basic.count + from - 1,
      book === 'basic' ? to : books.basic.count + to).filter(({ id }) => state.progress[id]?.level === 'learned').length;
    return `<a class="range-row" href="${esc(url('words/' + book, { from, to }))}"><span>${num(from)} – ${num(to)}</span><span>習得 ${count} / ${to-from+1}</span></a>`;
  }).join('');
  const last = c.byId.get(state.reading);
  return `<div class="breadcrumb">${link('library','教材目次')}</div>
    ${title(info.label, info.english, `<p class="title-aside"><strong>${n(info.count)}</strong><span>収録語</span></p>`)}
    <section class="measure">
      ${sectionTitle('指定範囲で読む・学ぶ')}
      <p class="muted">習得 ${n(learned)} / ${n(info.count)} 語</p>
      ${meter(learned, info.count, info.label + 'の習得率')}
      <form data-form="range" data-book="${book}" class="range-form">${rangeInputs(1, info.count, info.count)}
        <div class="actions"><button class="primary" type="submit" value="words">単語一覧</button><button type="submit" value="study">暗記する</button>
        ${last?.book === book ? `<a class="button" href="${detailUrl(last)}">続きを読む</a>` : ''}
        ${state.session && !state.session.finished && (!state.session.conditions.book || state.session.conditions.book === book)
          ? link('session','学習を再開',{ style:'button' }) : ''}</div>
        <p class="form-error" aria-live="polite"></p>
      </form>
    </section>
    <section>${sectionTitle('番号で探す', 'INDEX')}<div class="range-grid">${blocks}</div></section>`;
}

function wordStatus(state, id) {
  const current = state.progress[id]?.level || 'new';
  return `<span class="word-status" data-level="${current}">${levels[current]}</span>`;
}
function rows(c, items, options = {}) {
  const { params = {}, hideJapanese = false, current, mark = false, showBook = true } = options;
  return items.map((item) => {
    const entry = item.entry || item;
    const { id, book, number, headword } = entry;
    const lesson = c.lessons.get(id);
    const meaning = plainText(lesson?.translations?.[0] || lesson?.core);
    const isSaved = c.state.progress[id]?.bookmarked;
    return `<li class="word-row${current === id ? ' current' : ''}">
      <a href="${esc(detailUrl(entry, params))}" ${current === id ? 'aria-current="page"' : ''} class="word-row-link">
        <span class="word-num">${showBook ? `<small>${books[book].label}</small>` : ''}${num(number)}</span>
        <span class="word-col"><strong lang="en">${esc(headword)}</strong>
          ${hideJapanese ? '' : `<small>${esc(lesson ? meaning : '教材制作中')}</small>`}
        </span>
        <span class="row-state">${wordStatus(c.state,id)}${item.match != null ? `<small>${matchNames[item.match]}</small>` : ''}</span>
      </a>
      ${mark || isSaved ? `<button type="button" class="bookmark-mini" title="${isSaved ? '保存を解除' : 'ブックマーク'}" aria-label="${esc(headword)}を${isSaved ? 'ブックマークから解除' : 'ブックマーク'}" ${press(isSaved)} data-action="bookmark" data-id="${id}">${isSaved ? '★' : '☆'}</button>` : ''}
    </li>`;
  }).join('');
}
const pageSize = 60;
function pages(total, path, current, params) {
  if (total <= pageSize) return '';
  const count = Math.ceil(total/pageSize);
  return `<div class="pagination">
    ${current > 1 ? link(path,'前へ',{ params:{ ...params, page: current-1 },style:'button' }) : '<button type="button" disabled>前へ</button>'}
    <form data-form="page" data-path="${path}"><label>ページ<select name="page" data-submit>${Array.from({ length: count }, (_, i) => `<option value="${i+1}"${selected(i+1 === current)}>${i+1} / ${count}</option>`).join('')}</select></label></form>
    ${current < count ? link(path,'次へ',{ params:{ ...params, page: current+1 },style:'button' }) : '<button type="button" disabled>次へ</button>'}</div>`;
}
function paginate(c, items, path, opts = {}) {
  const page = Math.min(Math.max(Math.floor(Number(c.params.page)) || 1, 1), Math.max(1, Math.ceil(items.length/pageSize)));
  return `<div class="result-count" aria-live="polite">${n(items.length)} 件</div>${items.length
    ? `<ul class="word-list">${rows(c,items.slice((page-1)*pageSize,page*pageSize),opts)}</ul>${pages(items.length,path,page,c.params)}`
    : empty('条件に合う単語がありません。')}`;
}
export function listConditions(c, book) {
  const count = books[book].count;
  const rawFrom = Math.floor(Number(c.params.from)), rawTo = Math.floor(Number(c.params.to));
  const from = Math.min(count, Math.max(1, rawFrom || 1));
  const to = Math.max(from, Math.min(count, rawTo || count));
  const { state, catalog } = c;
  const items = catalog.filter((word) => word.book === book && word.number >= from && word.number <= to &&
    (!Object.hasOwn(levels,c.params.level) || (state.progress[word.id]?.level || 'new') === c.params.level));
  if (c.params.order === 'alpha') items.sort((a,b) => a.headword.localeCompare(b.headword,'en'));
  return { from,to,items };
}
export function wordList(c, book) {
  if (!Object.hasOwn(books,book)) return missing();
  const { from, to, items } = listConditions(c, book);
  const path = 'words/' + book;
  return `<div class="breadcrumb">${link('library','教材目次')}<span>›</span>${link('book/' + book,books[book].label)}</div>
    ${title('単語一覧',books[book].label + ' / ' + num(from) + '–' + num(to),
      link('study','この範囲で暗記',{ params:{ book, from, to }, style:'button' }))}
    <form data-form="list" data-path="${path}" class="filters">
      <label>並び順${select('order',{ number:'番号順',alpha:'アルファベット順' },c.params.order || 'number','data-submit')}</label>
      <label>習得状態${select('level',levelOptions,c.params.level || '','data-submit')}</label>
      ${checkbox('hide','日本語を隠す','1',c.params.hide === '1','data-submit')}
      <input name="from" value="${from}" type="hidden"><input name="to" value="${to}" type="hidden">
    </form>
    ${paginate(c,items,path,{ showBook:false, hideJapanese:c.params.hide === '1', params:c.params, mark:true })}`;
}

export function rich(value, kind, sheetFields = [], alwaysHide = false) {
  return segments(value).map(({ text, highlight }) => {
    if (!highlight) return esc(text);
    const concealed = alwaysHide || sheetFields.includes(kind);
    if (!concealed) return `<strong class="highlight">${esc(text)}</strong>`;
    return `<button type="button" data-action="reveal-highlight" class="highlight mask" aria-label="強調箇所を表示" aria-pressed="false"><span aria-hidden="true">${esc(text)}</span></button>`;
  }).join('');
}

function headwordText(headword, fields) {
  return fields.includes('headword') ? rich([{ text:headword,highlight:true }],'headword',fields) : esc(headword);
}
function spoken(text, speech, label = '発音') {
  return button('speak', label, 'small-button', `data-text="${esc(text)}"${speech ? '' : ' disabled title="この端末では読み上げを利用できません"'}`);
}
function section(key, html) {
  const [english, japanese] = sectionLabels[key];
  const index = Object.keys(sectionLabels).indexOf(key)+1;
  return `<section class="lesson-section" id="section-${key}" tabindex="-1">
    <h2><span>0${index}</span><b lang="en">${english}</b><small>${japanese}</small></h2><div class="lesson-body">${html}</div>
  </section>`;
}
function exampleBlock(example, sheetFields, speech) {
  return `<li class="example">
    <div class="example-en"><p lang="en">${rich(example.en,'en',sheetFields)}</p>${spoken(plainText(example.en),speech,'読み上げ')}</div>
    <p class="example-ja">${rich(example.ja,'ja',sheetFields)}</p>
    <p class="example-note">${rich(example.explanation,'explanation',sheetFields)}</p>
    ${example.pattern ? `<p class="example-pattern">語法　${esc(example.pattern)}</p>` : ''}
    ${example.note ? `<p class="example-note">${rich(example.note,'explanation',sheetFields)}</p>` : ''}
  </li>`;
}
function sensesBlock(senses, sheetFields, speech, prefix = '') {
  return `<div class="senses">${senses.map((sense, index) => {
    const code = prefix + String(index+1).padStart(2,'0');
    return `<details class="sense" open><summary><span>${code}</span><span>${esc(sense.pattern || sense.meaning)}${sense.pos ? ` <small>${esc(sense.pos)}</small>` : ''}</span></summary>
      <div class="sense-body">
        ${sense.pattern && sense.pattern !== sense.meaning ? `<p>${esc(sense.meaning)}</p>` : ''}
        ${sense.relation ? `<p>${rich(sense.relation,'explanation',sheetFields)}</p>` : ''}
        ${sense.note ? `<p class="muted">${rich(sense.note,'explanation',sheetFields)}</p>` : ''}
        ${sense.examples?.length ? `<ol class="examples">${sense.examples.map((e) => exampleBlock(e,sheetFields,speech)).join('')}</ol>` : ''}
        ${sense.children?.length ? sensesBlock(sense.children,sheetFields,speech,code+'.') : ''}
      </div>
    </details>`;
  }).join('')}</div>`;
}
function vocabularyPairs(groups, fields) {
  return groups.filter(([, entries]) => entries?.length).map(([label, entries]) =>
    `<div class="vocabulary-group"><h3>${label}</h3><dl>${entries.map((item) =>
      `<div><dt lang="en">${esc(item.term)}</dt>${item.note ? `<dd>${rich(item.note,'explanation',fields)}</dd>` : ''}</div>`).join('')}</dl></div>`).join('');
}

function lessonSections(lesson, prefs, speech) {
  const fields = prefs.sheet ? prefs.sheetFields : [];
  const text = (value, kind = 'explanation') => value ? `<p>${rich(value,kind,fields)}</p>` : '';
  const sections = {
    core: text(lesson.core), origin: text(lesson.origin), meaning: text(lesson.meaning),
    usage: lesson.senses?.length ? sensesBlock(lesson.senses,fields,speech) : '',
    comparison: vocabularyPairs([['類義語',lesson.synonyms],['対義語',lesson.antonyms]],fields),
    family: vocabularyPairs([['派生語',lesson.derivatives],['語源関連語',lesson.relatives]],fields),
    summary: lesson.translations?.length ? `<ul class="translations">${lesson.translations.map((value) => `<li>${rich(value,'ja',fields)}</li>`).join('')}</ul>` : '',
  };
  return Object.entries(sections).filter(([key,value]) => value && prefs.sections.includes(key));
}
function neighbor(entry, params, name) {
  return entry ? `<a class="button" data-neighbor="${name}" href="${esc(detailUrl(entry,params))}">${name === 'prev' ? '前の単語' : '次の単語'}</a>`
    : `<button type="button" disabled>${name === 'prev' ? '前の単語' : '次の単語'}</button>`;
}

export function word(c, entry) {
  if (!entry) return missing('その番号の単語は見つかりません。');
  const { book, number, headword, id } = entry;
  const { catalog, state, lessons } = c;
  const prefs = state.prefs;
  const lesson = lessons.get(id);
  const bookId = books[book];
  const { from, to, items } = listConditions(c, book);
  const index = items.findIndex((item) => item.id === id);
  const adj = index >= 0 ? [items[index-1],items[index+1]] : [catalog.find((e) => e.book === book && e.number === number-1), catalog.find((e) => e.book === book && e.number === number+1)];
  const side = index >= 0 ? Math.floor(index/40)*40 : 0;
  const blocks = lesson ? lessonSections(lesson,prefs,c.speech) : [];
  const saved = state.progress[id]?.bookmarked;
  const headerFields = lesson && prefs.sheet ? prefs.sheetFields : [];
  return `<div class="breadcrumb">${link('book/' + book,bookId.label)}<span>›</span>${link('words/' + book,'単語一覧',{ params:c.params })}</div>
  <div class="detail-layout">
    <aside class="detail-side">
      <div class="side-title"><h2>単語一覧</h2>${link('words/' + book,'すべて',{ params:c.params })}</div>
      <ul class="word-list">${rows(c,items.slice(side,side+40),{ showBook:false, hideJapanese:true, params:c.params, current:id })}</ul>
    </aside>
    <article class="word-article" data-word="${id}" id="word-article">
      <div class="entry-head">
        <div><p class="eyebrow">${bookId.label} <span>${num(number)}</span></p><h1 lang="en">${headwordText(headword,headerFields)}</h1></div>
        <div class="entry-actions">${spoken(headword,c.speech)}
          ${button('bookmark', saved ? '★ 保存済み' : '☆ 保存', '', `data-id="${id}" ${press(saved)}`)}
        </div>
      </div>
      <div class="entry-meta">
        <div>${lesson?.pronunciations?.length ? `<p lang="en">${lesson.pronunciations.map(esc).join(' / ')}</p>` : ''}
        ${lesson?.forms?.length ? `<p>${lesson.forms.map(esc).join(' ・ ')}</p>` : ''}</div>
        <label class="status-field">習得状態 ${select('word-level',levels,state.progress[id]?.level || 'new',`data-id="${id}"`)}</label>
      </div>
      <div class="entry-tools">
        ${neighbor(adj[0],c.params,'prev')}${neighbor(adj[1],c.params,'next')}
        <form data-form="jump" data-book="${book}"><label><span class="visually-hidden">単語番号</span><input name="number" type="number" inputmode="numeric" min="1" max="${bookId.count}" placeholder="番号" required></label><button type="submit">移動</button></form>
      </div>
      ${lesson ? `<div class="lesson-tools">
        ${blocks.length ? `<label>セクション ${select('jump-section',{ '':'移動先を選択', ...Object.fromEntries(blocks.map(([key]) => [key,sectionLabels[key][1]])) },'')}</label>` : ''}
        ${button('toggle-sheet','赤シート','',press(prefs.sheet))}
        ${link('settings','表示項目',{ params:{ section:'content' },style:'button' })}
      </div>${blocks.map(([key,body]) => section(key,body)).join('') || empty('教材表示の設定で、読みたい項目を選んでください。')}`
        : `<section class="unreleased"><h2>教材制作中</h2><p>解説と例文は教材の追加後に表示されます。</p></section>`}
      <div class="entry-footer">${neighbor(adj[0],c.params,'prev')}${neighbor(adj[1],c.params,'next')}
        ${link('words/' + book,'一覧に戻る',{ params:{ ...c.params, from, to },style:'button' })}</div>
    </article>
  </div>`;
}

function queryForm(c, path, hint) {
  return `<form data-form="search" data-path="${path}" role="search" class="search-form">
    <label>検索語<input type="search" autofocus name="q" value="${esc(c.params.q || '')}" placeholder="${esc(hint)}" enterkeyhint="search"></label>
    <label>教材${select('book',bookOptions,c.params.book || '','data-submit')}</label>
    <button class="primary" type="submit">検索</button>
  </form>`;
}
export function searchView(c) {
  return `${title('検索','SEARCH')}${queryForm(c,'search','見出し語・訳・例文・番号')}
    <div id="search-results">${searchResults(c)}</div>`;
}
export function searchResults(c) {
  const input = c.params.q || '';
  if (!input.trim()) return empty('英単語、訳、コアイメージ、例文、番号で検索できます。');
  return paginate(c, search(c.searchIndex(),input,c.params.book),'search',{ mark:true });
}
export function bookmarks(c) {
  const { catalog, state } = c;
  const query = normalize(c.params.q || '');
  const matches = query ? new Set(search(c.searchIndex(),query,c.params.book).map(({ entry }) => entry.id)) : null;
  const items = catalog.filter((entry) => state.progress[entry.id]?.bookmarked &&
    (!c.params.book || c.params.book === entry.book) && (!matches || matches.has(entry.id)));
  return `${title('ブックマーク','BOOKMARKS',link('study','保存語を学習',{ params:{ saved:1, book:c.params.book },style:'button' }))}
    ${queryForm(c,'bookmarks','保存した単語を検索')}${items.length ? paginate(c,items,'bookmarks',{ mark:true })
      : empty(query || c.params.book ? '条件に合う保存語がありません。' : '単語の詳細や一覧からブックマークできます。')}`;
}

export function studySetup(c) {
  const { state, params, catalog, lessons } = c;
  const prefs = state.prefs;
  const book = Object.hasOwn(books,params.book) ? params.book : '';
  const maximum = books[book]?.count || books.main.count;
  const from = Math.max(1,Math.min(maximum,Number(params.from) || 1));
  const to = Math.min(maximum,Math.max(from,Number(params.to) || maximum));
  const current = state.session;
  return `${title('学習条件','STUDY')}
    ${current && !current.finished ? `<div class="notice row-notice"><span>中断した学習があります（${current.round}周目・残り${current.queue.length-current.ratings.length}語）</span>${link('session','学習を再開',{ style:'primary' })}</div>` : ''}
    <form class="study-form measure" data-form="study">
      <fieldset><legend>出題範囲</legend>
        <label class="stacked">教材${select('book',bookOptions,book)}</label>
        ${rangeInputs(from,to,maximum)}
        <div class="filters"><label>習得状態${select('level',{ ...levelOptions, weak:'曖昧・未習得', notLearned:'覚えた以外' },params.level || '')}</label>${checkbox('saved','ブックマークのみ','1',params.saved === '1')}</div>
      </fieldset>
      <fieldset><legend>出題形式</legend>
        <div class="mode-grid">${Object.entries(modes).map(([key,label]) => `<label class="mode"><input type="radio" name="mode" value="${key}"${checked((params.mode || prefs.mode) === key)}>${label}</label>`).join('')}</div>
        <label class="stacked">出題順${select('order',{ number:'番号順',random:'ランダム' },prefs.order)}</label>
      </fieldset>
      <fieldset><legend>赤シートの出題対象</legend><div class="actions">
      ${Object.entries(sheetLabels).map(([key,label]) => checkbox('sheetFields',label,key,prefs.sheetFields.includes(key))).join('')}
      </div>${checkbox('narrow','次の周回は曖昧・未習得に絞る','1',prefs.narrowRounds)}</fieldset>
      <p class="notice" id="eligible">${lessons.size ? '条件を確認しています…' : `教材制作中 · 全${n(catalog.length)}語の見出し語を閲覧できます。出題は解説が追加された語から利用できます。`}</p>
      <p class="form-error" aria-live="polite"></p>
      <button class="primary" type="submit"${lessons.size ? '' : ' disabled'}>学習を開始</button>
    </form>`;
}

export function sessionView(c) {
  const session = c.state.session;
  if (!session) return `${title('暗記・テスト','STUDY')}${empty('進行中の学習はありません。')}${link('study','学習条件を選ぶ',{ style:'primary' })}`;
  if (session.finished) return resultView(c);
  const id = session.queue[session.ratings.length];
  const entry = c.byId.get(id);
  const lesson = c.lessons.get(id);
  const { mode, sheetFields } = session.conditions;
  const questions = prompts(lesson,mode,sheetFields);
  const example = questions[session.card];
  const heading = { en:'日本語の意味を思い出す', ja:'見出し語を思い出す', core:'コアイメージを思い出す',
    cloze:'強調箇所を思い出す', sheet:'隠した箇所を思い出す' }[mode];
  const joined = translations(lesson).join(' ／ ');
  const answers = session.revealed;
  const english = `<p class="quiz-word" lang="en">${headwordText(entry?.headword || '',mode === 'sheet' && !answers ? sheetFields : [])}</p>`;
  const japanese = mode === 'sheet' && lesson?.translations?.length ? `<ul class="translations">${lesson.translations
    .map((value) => `<li>${rich(value,'ja',answers ? [] : sheetFields)}</li>`).join('')}</ul>` : '';
  const examples = mode === 'sheet' && lesson?.senses?.length ? lessonSections(lesson,{ ...c.state.prefs, sections:['usage'],sheet:!answers,sheetFields },c.speech)[0]?.[1] : '';
  const prompt = {
    en: english, ja: `<p class="quiz-word">${esc(joined)}</p>`, core: english,
    cloze: example ? `<p class="quiz-example" lang="en">${rich(example.en,'en',answers ? [] : ['en'])}</p>` : '',
    sheet: `${english}<p>${rich(lesson?.core,'explanation',answers ? [] : sheetFields)}</p>${examples || ''}${japanese}`,
  }[mode];
  const answer = {
    en: `<p>${esc(joined)}</p>`, ja: english, core: `<p>${rich(lesson?.core,'explanation')}</p>`,
    cloze: example ? `<p>${rich(example.ja,'ja')}</p><p>${rich(example.explanation,'explanation')}</p>` : '',
    sheet: `<p>${esc(joined)}</p>`,
  }[mode];
  return `${title('暗記・テスト',modes[mode],link('home','中断して保存',{ style:'button' }))}
    <div class="measure quiz">
      <div class="quiz-progress"><span>${session.round} 周目</span><strong>${session.ratings.length+1} / ${session.queue.length} 語</strong><span>残り ${session.queue.length-session.ratings.length} 語</span></div>
      ${meter(session.ratings.length,session.queue.length,'この周の進捗')}
      ${session.card < questions.length ? `<section class="quiz-question"><h2>${heading}${mode === 'cloze' ? `<small>　例文 ${session.card+1} / ${questions.length}</small>` : ''}</h2>
        ${prompt}
        ${answers ? `<div class="quiz-answer" id="quiz-answer" tabindex="-1"><h3>解答</h3>${answer}</div>` : ''}
      </section>
      ${answers ? `<div class="ratings" aria-label="自己評価">${['missed','unsure','learned'].map((level) => button('rate',levels[level],level === 'learned' ? 'primary' : '',`data-level="${level}"`)).join('')}</div>`
        : button('show-answer','解答を表示','primary','id="show-answer"')}`
      : `${empty('教材の更新により今回の出題内容が利用できません。条件を選び直してください。')}${link('study','学習条件へ',{ style:'button' })}`}
    </div>`;
}

const sheetLabels = { headword:'見出し語', en:'英文', ja:'和訳', explanation:'解説・コアイメージ' };

export function resultView(c) {
  const session = c.state.session;
  if (!session?.finished) return `${title('学習結果','RESULTS')}${empty('完了した周回はまだありません。')}${link('study','学習条件へ',{ style:'button' })}`;
  const counts = { learned:0,unsure:0,missed:0 };
  for (const { level } of session.ratings) counts[level]++;
  const repeat = session.ratings.filter(({ level }) => level !== 'learned').map(({ id }) => c.byId.get(id)).filter(Boolean);
  const stats = [[session.queue.length,'出題'],[counts.learned,'習得'],[counts.unsure,'曖昧'],[counts.missed,'未習得']];
  return `${title('学習結果',session.round + ' 周目 / ' + modes[session.conditions.mode])}
    <div class="result-stats">${stats.map(([value,label]) => `<div><span>${label}</span><strong>${value}<small> 語</small></strong></div>`).join('')}</div>
    <div class="actions round-actions">
      ${button('next-round',session.conditions.narrowRounds ? `次の周回 · ${repeat.length}語` : `次の周回 · ${session.all.length}語`,'primary',
        session.conditions.narrowRounds && !repeat.length ? 'disabled' : '')}
      ${session.conditions.narrowRounds ? button('repeat-all','全単語を再出題') :
        button('repeat-weak','曖昧・未習得だけ再出題','',repeat.length ? '' : 'disabled')}
      ${link('study','条件を選び直す',{ style:'button' })}
    </div>
    ${sectionTitle('曖昧・未習得の単語')}${repeat.length ? paginate(c,repeat,'result') : empty('この周回の単語はすべて「覚えた」です。')}`;
}

export function review(c) {
  const kind = ['weak','unlearned'].includes(c.params.kind) ? c.params.kind : 'weak';
  const { catalog, state } = c;
  const values = kind === 'weak' ? ['unsure','missed'] : ['new','unsure','missed'];
  const items = catalog.filter((entry) => (!c.params.book || c.params.book === entry.book) &&
    values.includes(state.progress[entry.id]?.level || 'new'));
  const active = state.session;
  return `${title('復習・周回','REVIEW')}
    <nav class="sub-nav" aria-label="復習対象">
      <a href="${url('review',{ kind:'weak' })}" aria-current="${kind === 'weak' ? 'page' : 'false'}">苦手語</a>
      <a href="${url('review',{ kind:'unlearned' })}" aria-current="${kind === 'unlearned' ? 'page' : 'false'}">未習得語</a>${link('bookmarks','ブックマーク')}
    </nav>
    ${active ? `<div class="notice row-notice"><span>${active.round} 周目 · ${active.finished ? '結果を見る' : `残り ${active.queue.length-active.ratings.length} 語`}</span>
    ${link(active.finished ? 'result':'session',active.finished ? '結果・次の周回':'前回の学習を再開',{ style:'primary' })}</div>` : ''}
    <div class="actions review-actions">
      <form data-form="review" class="filters"><input type="hidden" name="kind" value="${kind}"><label>教材${select('book',bookOptions,c.params.book || '','data-submit')}</label></form>
      ${link('study','この条件で学習',{ params:{ book:c.params.book,level:kind === 'weak' ? 'weak' : 'notLearned' },style:'button' })}
    </div>
    ${paginate(c,items,'review',{ mark:true })}`;
}

export function records(c) {
  const { catalog, state } = c;
  const learnedEver = new Set(state.history.flatMap(({ ratings }) => ratings.map(({ id }) => id)));
  for (const { id } of state.session?.ratings || []) learnedEver.add(id);
  const history = [...state.history].reverse();
  const page = Math.min(Math.max(1,Math.floor(Number(c.params.page)) || 1),Math.max(1,Math.ceil(history.length/pageSize)));
  return `${title('学習記録','RECORDS')}
    <p class="record-summary"><strong>${n(learnedEver.size)}</strong> 語を学習済み <span>·</span> <strong>${n(history.length)}</strong> 周を完了</p>
    <div class="record-books">${Object.entries(books).map(([id,book]) => {
      const values = stats(catalog,state.progress,id);
      return `<section>${sectionTitle(book.label)}
        <p class="record-rate"><strong>${(values.learned/book.count*100).toFixed(1)}%</strong> <span>習得率</span></p>
        ${meter(values.learned,book.count,book.label + 'の習得率')}
        <dl>${Object.entries(values).map(([key,value]) => `<div><dt>${levels[key]}</dt><dd>${n(value)} 語</dd></div>`).join('')}</dl>
      </section>`;
    }).join('')}</div>
    <section>${sectionTitle('学習・周回履歴')}${history.length ? `<ol class="history">${history.slice((page-1)*pageSize,page*pageSize).map((item) =>
      `<li><time datetime="${esc(item.finished)}">${date(item.finished)}</time><strong>${modes[item.conditions.mode]}</strong><span>${item.round}周目 · ${item.ratings.length}語 · 習得${item.ratings.filter((r) => r.level === 'learned').length}語</span></li>`,
    ).join('')}</ol>${pages(history.length,'records',page,c.params)}` : empty('学習を一周すると、ここに記録が残ります。')}</section>`;
}

const colorLabels = { bg:'背景', text:'本文', accent:'アクセント', highlight:'ハイライト', rule:'罫線', muted:'補足文字' };
const presetLabels = { light:'ライト',dark:'ダーク',ivory:'アイボリー' };
const settingSections = { appearance:'外観',content:'教材表示',study:'学習',speech:'発音',data:'データ管理',about:'情報・出典' };

export function settings(c) {
  const p = c.state.prefs;
  const nav = Object.entries(settingSections).map(([key,label]) => button('settings-section',label,'quiet',`data-section="${key}"`)).join('');
  const panel = (key, body) => `<section id="settings-${key}" class="settings-section" tabindex="-1">${sectionTitle(settingSections[key])}${body}</section>`;
  return `${title('設定','SETTINGS')}
    <nav class="sub-nav settings-nav" aria-label="設定項目">${nav}</nav>
    <div class="settings-body">
      ${panel('appearance',`<div class="actions">${Object.keys(palettes).map((key) => button('preset',presetLabels[key],'',`data-theme="${key}" ${press(p.theme === key)}`)).join('')}
        ${button('reset-appearance','外観を初期値に戻す')}</div>
        <div class="color-grid">${Object.entries(colorLabels).map(([key,label]) => `<div><label for="hex-${key}">${label}</label>
          <div><input type="color" data-color="${key}" value="${esc(p.colors[key])}" aria-label="${label}のカラーピッカー">
          <input id="hex-${key}" data-hex="${key}" value="${esc(p.colors[key])}" maxlength="7" spellcheck="false" aria-label="${label}のHEX"></div>
        </div>`).join('')}</div>
        <div class="slider-grid">${slider('size','文字サイズ',14,24,1,p.size,'px')}${slider('leading','行間',1.35,2.2,.05,p.leading)}</div>
        <p class="form-error" id="contrast-feedback" aria-live="polite"></p>`)}
      ${panel('content',`<div class="checks-grid">${Object.entries(sectionLabels).map(([key,[,label]]) =>
        checkbox('section',label,key,p.sections.includes(key))).join('')}</div>
        <fieldset><legend>赤シート</legend>${checkbox('sheet','強調箇所を隠す','1',p.sheet)}
        <div class="actions">${Object.entries(sheetLabels).map(([key,label]) => checkbox('sheet-field',label,key,p.sheetFields.includes(key))).join('')}</div></fieldset>`)}
      ${panel('study',`<div class="filters"><label>標準の出題形式${select('pref-mode',modes,p.mode)}</label>
        <label>標準の出題順${select('pref-order',{ number:'番号順',random:'ランダム' },p.order)}</label></div>
        ${checkbox('pref-narrow','次の周回は曖昧・未習得に絞る','1',p.narrowRounds)}`)}
      ${panel('speech',c.speech ? `<div class="slider-grid">${slider('speed','読み上げ速度',.5,1.5,.1,p.speed,'×')}
        <label class="stacked">英語音声<span id="voices">${voiceSelect(c.voices,p.voice)}</span></label></div>
        ${spoken('Vault. English vocabulary.',true,'試聴する')}<p class="muted">音声の利用可否とオフライン読み上げは端末に依存します。</p>` :
        empty('この端末のブラウザーは音声読み上げに対応していません。'))}
      ${panel('data',`<h3>オフライン教材</h3><p id="offline-state" role="status">${esc(c.offline)}</p>
        <div class="actions">${button('update-app','教材・アプリの更新を確認','',c.canUpdate ? '' : 'disabled')}${c.install ? button('install','Vaultをインストール') : ''}</div>
        ${c.install ? '' : '<p class="muted">対応ブラウザーのメニュー、または共有メニューの「ホーム画面に追加」からインストールできます。</p>'}
        <h3>バックアップ</h3><p class="muted">学習記録、ブックマーク、再開位置、設定をJSONで保存します。</p>
        <div class="actions">${button('export','JSONを書き出す')}${button('restore','JSONから復元')}<input id="restore-file" type="file" accept=".json,application/json" hidden></div>
        <h3>初期化</h3><div class="actions">${button('reset-prefs','設定だけを初期化')}${button('reset-all','学習データと設定を初期化','danger')}</div>`)}
      ${panel('about',`<p>Vault · 教材版 ${esc(c.version)} · ${n(c.catalog.length)}語収録</p>
        <details><summary>単語リストの出典・ライセンス</summary><pre class="sources">${esc(c.sources)}</pre></details>`)}
    </div>`;
}

function slider(name,label,min,max,step,value,unit='') {
  return `<label class="stacked slider">${label}<span><input data-slider="${name}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"><output data-output="${name}">${value}${unit}</output></span></label>`;
}
export function voiceSelect(voices,value) {
  const options = { '':'端末の既定音声', ...Object.fromEntries(voices.map((voice) => [voice.voiceURI,voice.name])) };
  if (value && !Object.hasOwn(options,value)) options[value] = '選択済みの音声（現在利用できません）';
  return select('voice',options,value);
}
export function missing(message = '指定されたページは見つかりません。') {
  return `${title('ページが見つかりません')}${empty(message)}${link('home','ホームへ',{ style:'button' })}`;
}
