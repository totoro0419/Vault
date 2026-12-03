export const palettes = {
  light: { bg: '#fcfcf9', text: '#201f1e', accent: '#b3132b', highlight: '#c0102e', rule: '#c6c2bc', muted: '#605b55' },
  dark: { bg: '#171717', text: '#f6f0e8', accent: '#ff7388', highlight: '#ff8495', rule: '#655b58', muted: '#c4b9b0' },
  ivory: { bg: '#f6f1e5', text: '#272019', accent: '#89301d', highlight: '#a42a24', rule: '#b9a991', muted: '#655748' },
};

export const defaults = {
  theme: 'light', colors: palettes.light, size: 16, leading: 1.7,
  sections: ['core','origin','meaning','usage','comparison','family','summary'],
  sheet: false, sheetFields: ['en','ja','explanation'],
  order: '', browse: 'semantic', mode: 'en', narrowRounds: true, speed: 1, voice: '',
};

export function emptyState() {
  return { version: 1, prefs: structuredClone(defaults), progress: {}, history: [], session: null, reading: null, readingContext: null, readByBook: {}, positions: {}, updated: 0 };
}

const inRange = (value, min, max) => typeof value === 'number' && value >= min && value <= max;
const knownId = (id) => typeof id === 'string' && /^(basic|main):[1-9]\d*$/.test(id);
const statuses = ['new','learned','unsure','missed'];
const sheetKinds = [...defaults.sheetFields,'headword'];
const date = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const hex = (value) => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);

function validRating(item) {
  return knownId(item?.id) && statuses.slice(1).includes(item.level);
}

function validConditions(c) {
  return c && ['', 'basic','main'].includes(c.book) &&
    Number.isInteger(c.from) && Number.isInteger(c.to) && c.from > 0 && c.to >= c.from &&
    ['', ...statuses].includes(c.level) && typeof c.bookmarked === 'boolean' &&
    ['semantic','number','random'].includes(c.order) && (c.category == null || validCategory(c.category)) && ['en','ja','core','cloze','sheet'].includes(c.mode) &&
    Array.isArray(c.sheetFields) && c.sheetFields.every((value) => sheetKinds.includes(value)) &&
    (c.only == null || (Array.isArray(c.only) && c.only.every((value) => statuses.includes(value)))) &&
    typeof c.narrowRounds === 'boolean';
}
function validRound(record) {
  return record && typeof record.id === 'string' && record.id.length > 0 &&
    Number.isInteger(record.round) && record.round > 0 &&
    date(record.started) && validConditions(record.conditions) &&
    Array.isArray(record.ratings) && record.ratings.every(validRating) &&
    new Set(record.ratings.map(({ id }) => id)).size === record.ratings.length;
}

function validSession(s) {
  if (!validRound(s) || !Array.isArray(s.all) || !Array.isArray(s.queue) ||
      !s.all.length || !s.queue.length || !s.all.every(knownId)) return false;
  const all = new Set(s.all);
  return all.size === s.all.length && s.queue.every((id) => all.has(id)) && new Set(s.queue).size === s.queue.length &&
    s.ratings.length <= s.queue.length && s.ratings.every(({ id }, index) => id === s.queue[index]) &&
    (s.finished == null ? s.ratings.length < s.queue.length : date(s.finished) && s.ratings.length === s.queue.length) &&
    Number.isInteger(s.card) && s.card >= 0 && typeof s.revealed === 'boolean' &&
    (s.pending == null || statuses.slice(1).includes(s.pending));
}

const validCategory = (value) => typeof value === 'string' && /^(all|[A-Z](?:\d{2}(?:\.\d+)?)?)$/.test(value);
function validReadingContext(context) {
  return context && ['semantic','number'].includes(context.view) && context.params &&
    Object.entries(context.params).every(([key,value]) => ['category','from','to','order','level','hide','bounded'].includes(key) && typeof value === 'string');
}

export function readBackup(raw) {
  const data = raw?.vaultBackup === 1 ? raw.data : raw;
  const p = data?.prefs;
  const map = (value) => value && typeof value === 'object' && !Array.isArray(value);
  const validPrefs = p && ['light','dark','ivory'].includes(p.theme) && map(p.colors) &&
    Object.keys(defaults.colors).every((key) => hex(p.colors[key])) &&
    inRange(p.size, 14, 24) && inRange(p.leading, 1.35, 2.2) && inRange(p.speed, 0.5, 1.5) &&
    Array.isArray(p.sections) && p.sections.every((key) => defaults.sections.includes(key)) &&
    Array.isArray(p.sheetFields) && p.sheetFields.every((key) => sheetKinds.includes(key)) &&
    ['','semantic','number','random'].includes(p.order) && (p.browse == null || ['semantic','number'].includes(p.browse)) && ['en','ja','core','cloze','sheet'].includes(p.mode) &&
    typeof p.narrowRounds === 'boolean' && typeof p.sheet === 'boolean' && typeof p.voice === 'string';
  if (data?.version !== 1 || !validPrefs || !map(data.progress) ||
      !Object.entries(data.progress).every(([id, item]) => knownId(id) && statuses.includes(item?.level) &&
        typeof item.bookmarked === 'boolean' && (item.updated == null || date(item.updated))) ||
      !Array.isArray(data.history) || !data.history.every((record) => validRound(record) && date(record.finished)) ||
      (data.session !== null && !validSession(data.session)) ||
      (data.reading !== null && !knownId(data.reading)) ||
      (data.readingContext != null && !validReadingContext(data.readingContext)) ||
      (data.readByBook != null && (!map(data.readByBook) || !Object.entries(data.readByBook).every(([book,id]) =>
        ['basic','main'].includes(book) && knownId(id) && id.startsWith(book + ':')))) || !map(data.positions) ||
      !Object.entries(data.positions).every(([id, value]) => knownId(id) && Number.isFinite(value) && value >= 0)) {
    throw new Error('Vaultのバックアップ形式を確認してください。');
  }
  return structuredClone(data);
}

export async function openStore() {
  const req = indexedDB.open(`vault:${new URL('../..', import.meta.url).pathname}:${document.body.dataset.fixture || 'live'}`, 1);
  const db = await new Promise((resolve, reject) => {
    req.onupgradeneeded = () => req.result.createObjectStore('vault');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('別のタブでVaultが開いています。'));
  });
  db.onversionchange = () => db.close();
  function transaction(mode, change) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('vault', mode);
      const store = tx.objectStore('vault');
      const read = store.get('state');
      let result;
      let reason;
      read.onsuccess = () => {
        result = read.result || emptyState();
        if (change) {
          try {
            result = change(result);
            result.updated = (read.result?.updated || 0) + 1;
            store.put(result, 'state');
          } catch (error) {
            reason = error;
            tx.abort();
          }
        }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = tx.onerror = () => reject(reason || tx.error || new Error('データを保存できませんでした。'));
    });
  }
  return { read: () => transaction('readonly'), update: (change) => transaction('readwrite', change) };
}
