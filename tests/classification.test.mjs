import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { books, parseWordlist, adaptContent } from '../app/src/catalog.js';
import { indexClassification, prepareClassification } from '../app/src/classification.js';
import { advance, begin, pickStudyWords, prompts, refreshSession } from '../app/src/study.js';
import { emptyState, readBackup } from '../app/src/store.js';

const read = path => readFile(new URL('../'+path,import.meta.url),'utf8');
const original = (await Promise.all(Object.entries(books).map(async ([book,meta]) =>
  parseWordlist(book,await read('data/'+meta.file))))).flat();
const source = JSON.parse(await read('content/semantic-classification-v1/words.json'));
const taxonomy = JSON.parse(await read('content/semantic-classification-v1/taxonomy.json'));
const catalog = prepareClassification(source,taxonomy,original);
const classification = indexClassification(taxonomy,catalog);
const { nodes, roots, display, ordered } = classification;

test('all 3,016 original IDs, authored order and unique primary membership at every displayed level', () => {
  assert.deepEqual(catalog.map(e=>e.id),original.map(e=>e.id));
  assert.deepEqual(ordered.map(e=>e.semanticOrder),Array.from({length:3016},(_,i)=>i+1));
  assert.equal(new Set(roots.flatMap(node=>node.words.map(e=>e.id))).size,3016);
  assert.equal(roots.reduce((total,node)=>total+node.words.length,0),3016);
  for (const node of nodes.values()) {
    const expected = ordered.filter(entry => {
      for (let branch=display.get(entry.semanticCategory);branch;branch=branch.parent) if (branch === node) return true;
      return false;
    });
    assert.deepEqual(node.words,expected);
    if (node.children.length) assert.equal(node.words.length,node.children.reduce((sum,child)=>sum+child.words.length,0));
  }
  assert.equal(nodes.get('V01.1').words[0].headword,'be');
  assert.equal(nodes.get('X').words.length,1);
  assert.equal(display.get('X01.2').id,'X');
  assert.throws(()=>prepareClassification({...source,words:source.words.slice(1)},taxonomy,original),/収録語数/);
});

test('classification never supplies lessons and partial lessons only enable applicable questions', () => {
  const probe = { ...source,words:source.words.map(row=>({...row,cores:['archived core']})) };
  assert.deepEqual(prepareClassification(probe,taxonomy,original),catalog);
  const [entry] = ordered;
  assert.equal(entry.core,undefined);
  const lessons = adaptContent({schemaVersion:1,contentVersion:'partial',words:[{...entry,origin:'語源のみ'}]},catalog);
  for (const mode of ['en','ja','core','cloze','sheet']) assert.deepEqual(prompts(lessons.get(entry.id),mode,[]),[]);
});

test('category sessions preserve scope, order, state filters and completed ratings across lesson changes', () => {
  const category = 'V';
  const selected = nodes.get(category).words;
  const sample = [selected[0],selected[2],selected[4]];
  const other = catalog.find(entry=>entry.secondaryCategories.some(id=>id.startsWith('V')) && !entry.semanticCategory.startsWith('V'));
  const lessons = new Map([...sample,other].map(entry=>[entry.id,{core:'説明'}]));
  const conditions = { category,book:'',from:1,to:2300,order:'semantic',level:'',bookmarked:false,
    only:null,mode:'core',sheetFields:[],narrowRounds:true };
  const progress = { [sample[1].id]:{level:'learned',bookmarked:true} };
  const ids = pickStudyWords(catalog,lessons,progress,conditions,classification);
  assert.deepEqual(ids,sample.map(e=>e.id));
  assert.deepEqual(pickStudyWords(catalog,lessons,progress,{...conditions,order:'number'},classification),
    catalog.filter(e=>ids.includes(e.id)).map(e=>e.id));
  assert.deepEqual(pickStudyWords(catalog,lessons,progress,{...conditions,order:'random'},classification).sort(),[...ids].sort());
  assert.deepEqual(pickStudyWords(catalog,lessons,progress,{...conditions,only:['new']},classification),[ids[0],ids[2]]);
  assert.deepEqual(pickStudyWords(catalog,lessons,progress,{...conditions,bookmarked:true},classification),[ids[1]]);
  const data = emptyState();
  data.session = advance(begin(conditions,ids),'missed',1).session;
  data.readingContext = {view:'semantic',params:{category}};
  assert.deepEqual(readBackup(data),data);
  lessons.delete(ids[1]);
  const resumed = refreshSession({...data.session,revealed:true},lessons);
  assert.deepEqual(resumed.queue,[ids[0],ids[2]]);
  assert.deepEqual(resumed.ratings,data.session.ratings);
  assert.equal(resumed.revealed,false);
  assert.equal(readBackup({...data,session:resumed}).session.conditions.category,category);
  const old = emptyState();
  delete old.prefs.browse;
  delete old.readingContext;
  old.prefs.order = 'number';
  assert.deepEqual(readBackup(old),old);
});
