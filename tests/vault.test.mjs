import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { books, parseWordlist, adaptContent, validateContent, makeSearchIndex, search, flattenSenses } from '../app/src/catalog.js';
import { begin, advance, nextRound, prompts, pickStudyWords, roundRecord } from '../app/src/study.js';
import { emptyState, readBackup } from '../app/src/store.js';
import { fixturePack } from './fixture.mjs';

const inputs = Object.fromEntries(await Promise.all(Object.entries(books).map(async ([book, { file }]) =>
  [book,await readFile(new URL('../data/' + file,import.meta.url),'utf8')])));
const catalog = Object.keys(books).flatMap((book) => parseWordlist(book,inputs[book]));
const pack = fixturePack(catalog);
const lessons = adaptContent(pack,catalog);
const conditions = { book:'main', from:1,to:3, level:'',order:'number',mode:'en',bookmarked:false,only:null,
  sheetFields:['en','ja','explanation'], narrowRounds:true };

test('official catalog preserves every original headword and independent numbering', () => {
  assert.equal(catalog.length,3016);
  const ids = new Set(catalog.map(({ id }) => id));
  assert.equal(ids.size,3016);
  assert.equal(new Set(catalog.map(({ headword }) => headword.toLowerCase())).size,3016);
  for (const book of Object.keys(books)) {
    const actual = catalog.filter((entry) => entry.book === book);
    const original = inputs[book].split(/\r?\n/).filter(Boolean);
    assert.equal(actual.length,original.length);
    actual.forEach(({ number,headword,id },index) => {
      const source = original[index];
      assert.equal(book === 'basic' ? number + '\t' + headword : headword,source);
      assert.equal(number,index+1);
      assert.equal(id,book + ':' + number);
    });
  }
  assert.equal(catalog.find(({ id }) => id === 'main:2274').headword,'immense');
  assert.equal(catalog.find(({ id }) => id === 'main:1962').headword,'immerse');
});

test('adapter handles 2, 20 and 55 examples, nested senses, and optional fields', () => {
  assert.deepEqual(['main:1','main:2','main:3'].map((id) => prompts(lessons.get(id),'cloze',[]).length),[2,20,55]);
  assert.equal(flattenSenses(lessons.get('main:1').senses).length,4);
  assert.equal(lessons.get('main:3').origin,undefined);
  assert.throws(() => validateContent({ ...pack,words:[{ ...pack.words[0],core:undefined }] },catalog),/core/);
  assert.throws(() => validateContent({ ...pack,words:[{ ...pack.words[0],headword:'changed' }] },catalog),/headword/);
  assert.throws(() => validateContent({ ...pack,words:[pack.words[0],pack.words[0]] },catalog),/重複/);
  const incomplete = structuredClone(pack);
  delete incomplete.words[0].senses[0].examples[0].explanation;
  assert.throws(() => validateContent(incomplete,catalog),/explanation/);
});

test('search ranks exact before prefix and substring and includes both numbering systems', () => {
  const index = makeSearchIndex(catalog,lessons);
  const result = search(index,'ＡＧＲＥＥ');
  assert.equal(result[0].entry.id,'main:1');
  assert.equal(result[0].match,0);
  const ranked = search([...index, { entry:{ book:'main' }, word:'disagree', fields:[] },
    { entry:{ book:'main' }, word:'agreement', fields:[] }],'agree');
  assert.deepEqual([...new Set(ranked.map(({ match }) => match))],[0,1,2]);
  assert.equal(search(index,'同意する')[0].entry.id,'main:1');
  assert.equal(search(index,'テスト項目')[0].entry.id,'main:1');
  assert.equal(search(index,'test 55')[0].entry.id,'main:3');
  assert.deepEqual(search(index,'0002').filter(({ match }) => match === 0).map(({ entry }) => entry.id),['basic:2','main:2']);
  assert.equal(search(index,'0002','main')[0].entry.id,'main:2');
  assert.equal(search(index,'基礎編').filter(({ match }) => match === 0).length,716);
  const positions = search(index,'agree').map(({ match }) => match);
  assert.deepEqual(positions,[...positions].sort());
});

test('study selects applicable words, narrows rounds, and preserves weakest cloze rating', () => {
  for (const mode of ['en','ja','core','cloze','sheet']) {
    assert.equal(pickStudyWords(catalog,lessons,{}, { ...conditions,mode,to:10 }).length,3);
  }
  assert.equal(pickStudyWords(catalog,lessons,{}, { ...conditions,mode:'sheet',sheetFields:[] }).length,0);
  assert.deepEqual(pickStudyWords(catalog,lessons,{ 'main:2':{ level:'unsure',bookmarked:true } },
    { ...conditions,bookmarked:true,only:['unsure'] }),['main:2']);
  const run = begin(conditions,['main:1','main:2','main:3']);
  const first = advance(run,'learned',1).session;
  const second = advance(first,'unsure',1).session;
  const third = advance(second,'missed',1).session;
  assert.equal(roundRecord(third).ratings.length,3);
  assert.ok(third.finished);
  assert.deepEqual(nextRound(third,false).queue,['main:2','main:3']);
  assert.deepEqual(nextRound(third,true).queue,run.all);
  const cloze = begin({ ...conditions,mode:'cloze' },['main:1']);
  const firstExample = advance(cloze,'unsure',2);
  assert.equal(firstExample.rating,undefined);
  assert.equal(firstExample.session.card,1);
  assert.equal(advance(firstExample.session,'learned',2).rating.level,'unsure');
});

test('backup round-trip retains active round, positions, colors and marks; malformed import is rejected', () => {
  const data = emptyState();
  data.session = advance(begin(conditions,['main:1','main:2']),'missed',1).session;
  data.positions['main:1'] = 731;
  data.reading = 'main:1';
  data.progress['main:1'] = { level:'missed',bookmarked:true };
  data.prefs.colors.highlight = '#0643a0';
  assert.deepEqual(readBackup({ vaultBackup:1,data:JSON.parse(JSON.stringify(data)) }),data);
  assert.throws(() => readBackup({ ...data,session:{ ...data.session,card:-1 } }),/形式/);
  assert.throws(() => readBackup({ ...data,prefs:{ ...data.prefs,colors:{} } }),/形式/);
});

test('adapter can replace content without changing study keys', () => {
  const state = { 'main:1': { level:'learned',bookmarked:true } };
  const next = adaptContent({ ...pack,contentVersion:'fixture-v2',words:pack.words.map((entry) =>
    entry.id === 'main:1' ? { ...entry,origin:'更新後' } : entry) },catalog);
  assert.equal(next.get('main:1').origin,'更新後');
  assert.equal(state[next.get('main:1').id].level,'learned');
});
