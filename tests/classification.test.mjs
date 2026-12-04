import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { books, parseWordlist, adaptContent } from '../app/src/catalog.js';
import { prepareClassification, semanticEntries, displayCategory } from '../app/src/classification.js';
import { prompts } from '../app/src/study.js';
const read = p => readFile(new URL('../'+p,import.meta.url),'utf8');
test('complete classification, original IDs, core-only eligibility', async () => {
  const catalog = (await Promise.all(Object.entries(books).map(async ([book,meta]) => parseWordlist(book,await read('data/'+meta.file))))).flat();
  const source = JSON.parse(await read('content/semantic-classification-v1/words.json'));
  const taxonomy = JSON.parse(await read('content/semantic-classification-v1/taxonomy.json'));
  const prepared = prepareClassification(source,taxonomy,catalog);
  assert.equal(prepared.words.length,source.words.filter(row=>row.cores.length).length);
  assert.deepEqual(prepared.catalog.map(e=>e.id),catalog.map(e=>e.id));
  const lessons = adaptContent({schemaVersion:1,contentVersion:'core-v1',words:prepared.words},prepared.catalog);
  assert.equal(lessons.size,prepared.words.length);
  for (const row of source.words) {
    const word = lessons.get(row.section+':'+row.id);
    if (!row.cores.length) { assert.equal(word,undefined); continue; }
    assert.equal(word.core,row.cores.join(' ／ '));
    assert.equal(prompts(word,'core',[]).length,1);
    assert.equal(prompts(word,'en',[]).length,0);
    assert.equal(prompts(word,'cloze',[]).length,0);
  }
  assert.equal(semanticEntries(prepared.catalog,'V01.1')[0].headword,'be');
  assert.equal(semanticEntries(prepared.catalog,'X').length,1);
  assert.equal(displayCategory(taxonomy,'X01.2'),'X');
  assert.throws(()=>prepareClassification({...source,words:source.words.slice(1)},taxonomy,catalog),/収録語数/);
});
