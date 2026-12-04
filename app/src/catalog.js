export const books = {
  basic: { label: '基礎編', english: 'FOUNDATION', count: 716, unit: 50, file: 'basic_wordlist.txt' },
  main: { label: '本編', english: 'STANDARD', count: 2300, unit: 100, file: 'wordlist.txt' },
};
export const levels = { new: '未学習', learned: '覚えた', unsure: '曖昧', missed: '覚えていない' };
export const modes = {
  en: '英語 → 日本語', ja: '日本語 → 英語', core: 'コアイメージ', cloze: '例文穴埋め', sheet: '赤シート',
};
export const sectionLabels = {
  core: ['CORE', 'コアイメージ'], origin: ['ORIGIN', '語源'], meaning: ['MEANING', '意味の広がり'],
  usage: ['USAGE', '語義・語法と例文'], comparison: ['COMPARISON', '類義語・対義語'],
  family: ['FAMILY', '派生語・語源関連語'], summary: ['SUMMARY', '日本語訳一覧'],
};

export function parseWordlist(book, source) {
  const lines = source.replace(/^\uFEFF/, '').replace(/(?:\r?\n)+$/, '').split(/\r?\n/);
  if (lines.length !== books[book].count) throw new Error(`${book} の収録語数: ${lines.length}`);
  return lines.map((line, index) => {
    const number = index + 1;
    const prefix = `${number}\t`;
    if (book === 'basic' && !line.startsWith(prefix)) throw new Error(`基礎編 ${number} の番号が不正です`);
    const headword = book === 'basic' ? line.slice(prefix.length) : line;
    if (!headword.trim() || headword.includes('\t')) throw new Error(`${book}:${number} の見出し語が不正です`);
    return { id: `${book}:${number}`, book, number, headword };
  });
}

const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const plain = (value) => value && typeof value === 'object' && !Array.isArray(value);
const own = (object, key) => Object.hasOwn(object, key);

export function validateContent(pack, catalog) {
  const fail = (where, detail) => { throw new Error(`${where}: ${detail}`); };
  if (pack?.schemaVersion !== 1 || !Array.isArray(pack.words)) fail('教材', 'schemaVersion または words が不正です');
  if (!nonempty(pack.contentVersion)) fail('教材', 'contentVersion が必要です');
  const words = new Map(catalog.map((entry) => [entry.id, entry]));
  const seen = new Set();

  function stringFields(object, fields, where) {
    for (const field of fields) {
      if (own(object, field) && !nonempty(object[field])) fail(where, `${field} は空でない文字列が必要です`);
    }
  }
  function array(object, key, where) {
    if (!own(object, key)) return [];
    if (!Array.isArray(object[key])) fail(where, `${key} は配列が必要です`);
    return object[key];
  }
  function rich(value, where) {
    if (nonempty(value)) return;
    if (!Array.isArray(value) || !value.length || !value.map((part) => part?.text).join('').trim()) {
      fail(where, '本文が必要です');
    }
    for (const part of value) {
      if (!plain(part) || typeof part.text !== 'string' || !part.text ||
          (own(part, 'highlight') && typeof part.highlight !== 'boolean')) fail(where, '強調付き本文の書式が不正です');
    }
  }
  function senses(items, where) {
    items.forEach((sense, index) => {
      const path = `${where}[${index}]`;
      if (!plain(sense) || !nonempty(sense.meaning)) fail(path, 'meaning が必要です');
      stringFields(sense, ['pos','pattern'], path);
      for (const key of ['relation','note']) if (own(sense, key)) rich(sense[key], `${path}.${key}`);
      array(sense, 'examples', path).forEach((example, number) => {
        const at = `${path}.examples[${number}]`;
        if (!plain(example)) fail(at, '例文はオブジェクトが必要です');
        for (const key of ['en','ja','explanation']) rich(example[key], `${at}.${key}`);
        stringFields(example, ['pattern'], at);
        if (own(example, 'note')) rich(example.note, `${at}.note`);
      });
      senses(array(sense, 'children', path), `${path}.children`);
    });
  }
  for (const item of pack.words) {
    const id = item?.id;
    const source = words.get(id);
    if (!plain(item) || !source || seen.has(id)) fail(id || '単語', '元リストにないIDまたは重複IDです');
    seen.add(id);
    for (const field of ['number','headword','book']) {
      if (item[field] !== source[field]) fail(id, `${field} が元リストと一致しません`);
    }
    rich(item.core, `${id}.core`);
    for (const field of ['origin','meaning']) if (own(item, field)) rich(item[field], `${id}.${field}`);
    if (!Array.isArray(item.senses) || (item.stage === 'core-only' ? item.senses.length !== 0 : !item.senses.length)) fail(id, 'senses が必要です（コアイメージのみの教材では空配列）');
    if (own(item,'stage') && item.stage !== 'core-only') fail(id, '不明な教材段階です');
    senses(item.senses, `${id}.senses`);
    for (const field of ['pronunciations','forms']) {
      for (const v of array(item, field, id)) if (!nonempty(v)) fail(id, `${field} に空の項目があります`);
    }
    for (const value of array(item,'translations',id)) rich(value, `${id}.translations`);
    for (const field of ['synonyms','antonyms','derivatives','relatives']) {
      for (const row of array(item, field, id)) {
        if (!plain(row) || !nonempty(row.term)) fail(id, `${field} に term が必要です`);
        if (own(row, 'note')) rich(row.note, `${id}.${field}.note`);
      }
    }
  }
  return pack;
}

export function adaptContent(pack, catalog) {
  // Keep the display model and stored progress stable when a new schema is added here.
  const verified = validateContent(pack, catalog);
  return new Map(verified.words.map((word) => [word.id, word]));
}

export function segments(rich) {
  return typeof rich === 'string' ? [{ text: rich }] : (rich || []);
}
export function plainText(rich) {
  return segments(rich).map(({ text }) => text).join('');
}
export function flattenSenses(senses = []) {
  return senses.flatMap((sense) => [sense, ...flattenSenses(sense.children)]);
}
export function translations(lesson) {
  return lesson?.translations?.length ? lesson.translations.map(plainText) : flattenSenses(lesson?.senses).map(({ meaning }) => meaning);
}

export const normalize = (text) => String(text).normalize('NFKC').trim().toLowerCase();
export function makeSearchIndex(catalog, lessons) {
  return catalog.map((entry) => {
    const lesson = lessons.get(entry.id);
    const senses = flattenSenses(lesson?.senses);
    return {
      entry,
      word: normalize(entry.headword),
      fields: [books[entry.book].label, plainText(lesson?.core), ...translations(lesson),
        ...senses.flatMap((sense) => [
          sense.meaning, sense.pattern || '',
          ...(sense.examples || []).flatMap((example) => [plainText(example.en), plainText(example.ja)]),
        ])].map(normalize),
    };
  });
}

export function search(index, input, book = '') {
  const query = normalize(input);
  if (!query) return [];
  const numeric = /^\d+$/.test(query) ? Number(query) : null;
  const rank = (value) => value === query ? 0 : value.startsWith(query) ? 1 : value.includes(query) ? 2 : 3;
  const matches = [];
  for (const { entry, word, fields } of index) {
    if (book && entry.book !== book) continue;
    const headwordMatch = rank(word);
    let match = headwordMatch;
    if (numeric !== null) {
      match = entry.number === numeric ? 0 : String(entry.number).startsWith(String(numeric)) ? 1 : 3;
    } else {
      for (const field of fields) {
        if (match === 0) break;
        match = Math.min(match,rank(field));
      }
    }
    if (match < 3) matches.push({ entry, match, headwordMatch });
  }
  return matches.sort((a, b) => a.match - b.match || a.headwordMatch - b.headwordMatch);
}
