import { flattenSenses, segments, translations } from './catalog.js';

export function prompts(lesson, mode, sheetFields) {
  if (!lesson) return [];
  if (mode === 'en' || mode === 'ja') return translations(lesson).length ? [null] : [];
  if (mode === 'core') return lesson.core ? [null] : [];
  if (mode === 'sheet') {
    const highlighted = (value) => segments(value).some((part) => part.highlight);
    if (sheetFields.includes('headword')) return [null];
    if (sheetFields.includes('ja') && (lesson.translations || []).some(highlighted)) return [null];
    const senses = flattenSenses(lesson.senses);
    const core = sheetFields.includes('explanation') && highlighted(lesson.core);
    const examples = senses.some((sense) => {
      const explanation = sheetFields.includes('explanation') && [sense.relation,sense.note].some(highlighted);
      return explanation || (sense.examples || []).some((example) => ['en','ja'].some(field => sheetFields.includes(field) && highlighted(example[field])) ||
        (sheetFields.includes('explanation') && [example.explanation,example.note].some(highlighted)));
    });
    return core || examples ? [null] : [];
  }
  return flattenSenses(lesson.senses)
    .flatMap((sense) => sense.examples || [])
    .filter((example) => segments(example.en).some((part) => part.highlight));
}

export function studyScope(catalog, classification, conditions) {
  const { category, book, from = 1, to = Infinity, order } = conditions;
  const scope = category && category !== 'all' ? classification?.nodes.get(category)?.words || [] :
    order === 'semantic' ? classification?.ordered || [] : catalog;
  let items = scope.filter(entry => (!book || entry.book === book) && entry.number >= from && entry.number <= to);
  if (order === 'number' && category && category !== 'all') {
    items.sort((a,b) => a.book.localeCompare(b.book) || a.number - b.number);
  }
  return items;
}

export function pickStudyWords(catalog, lessons, progress, conditions, classification) {
  const ids = studyScope(catalog,classification,conditions).filter((entry) => {
    const saved = progress[entry.id];
    return (!conditions.level || (saved?.level || 'new') === conditions.level) &&
      (!conditions.bookmarked || saved?.bookmarked) &&
      (!conditions.only || conditions.only.includes(saved?.level || 'new')) &&
      prompts(lessons.get(entry.id), conditions.mode, conditions.sheetFields).length;
  }).map(({ id }) => id);
  return conditions.order === 'random' ? shuffled(ids) : ids;
}

// Completed ratings stay in place when a new release removes a pending prompt.
export function refreshSession(session, lessons) {
  if (!session || session.finished) return session;
  const { conditions, queue, ratings } = session;
  const count = id => prompts(lessons.get(id),conditions.mode,conditions.sheetFields).length;
  const pending = queue.slice(ratings.length);
  const available = pending.filter(id => count(id));
  if (!available.length && !ratings.length) return session;
  const currentChanges = available[0] !== pending[0] || session.card >= count(available[0]);
  if (available.length === pending.length && !currentChanges) return session;
  return { ...session, queue:[...queue.slice(0,ratings.length),...available],
    ...(currentChanges ? { card:0, pending:null, revealed:false } : {}),
    ...(available.length ? {} : { finished:new Date().toISOString() }) };
}

function shuffled(ids) {
  const result = [...ids];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function begin(conditions, ids) {
  return {
    id: globalThis.crypto.randomUUID(), conditions, all: ids, queue: ids, ratings: [],
    round: 1, card: 0, revealed: false, started: new Date().toISOString(),
  };
}

const ratingRank = { missed: 0, unsure: 1, learned: 2 };
export function advance(session, level, questionCount) {
  const id = session.queue[session.ratings.length];
  if (!id) return { session };
  const effective = session.card > 0 && ratingRank[session.pending] < ratingRank[level] ? session.pending : level;
  if (session.card + 1 < questionCount) {
    return { session: { ...session, card: session.card + 1, pending: effective, revealed: false } };
  }
  const next = { ...session, card: 0, pending: null, revealed: false, ratings: [...session.ratings, { id, level: effective }] };
  if (next.ratings.length === next.queue.length) {
    next.finished = new Date().toISOString();
  }
  return { session: next, rating: { id, level: effective } };
}

export function nextRound(session, all, lessons) {
  const candidates = all ? session.all : session.ratings.filter(({ level }) => level !== 'learned').map(({ id }) => id);
  const ids = lessons ? candidates.filter(id => prompts(lessons.get(id),session.conditions.mode,session.conditions.sheetFields).length) : candidates;
  if (!ids.length) return null;
  return {
    ...session, queue: session.conditions.order === 'random' ? shuffled(ids) : ids,
    ratings: [], round: session.round + 1, started: new Date().toISOString(),
    finished: null, card: 0, pending: null, revealed: false,
  };
}

export function roundRecord(session) {
  return {
    id: session.id, round: session.round, started: session.started, finished: session.finished,
    conditions: session.conditions, ratings: session.ratings,
  };
}
