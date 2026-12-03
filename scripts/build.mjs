import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { books, parseWordlist, adaptContent } from '../app/src/catalog.js';
import { prepareClassification } from '../app/src/classification.js';

const root = new URL('../', import.meta.url);
const file = (relative) => new URL(relative, root);
const read = (relative) => readFile(file(relative), 'utf8');
const fixture = process.argv.includes('--fixture');
const out = file(fixture ? '.vault-test/' : 'dist/');
let catalog = (await Promise.all(Object.entries(books).map(async ([book, info]) =>
  parseWordlist(book, await read(`data/${info.file}`))))).flat();
if (new Set(catalog.map(({ headword }) => headword.trim().toLowerCase())).size !== catalog.length) {
  throw new Error('見出し語が重複しています');
}

const gettingStarted = { schemaVersion: 1, contentVersion: 'unreleased', words: [] };
let pack;
if (fixture) {
  const { fixturePack } = await import('../tests/fixture.mjs');
  pack = fixturePack(catalog);
} else {
  try {
    pack = JSON.parse(await read('data/vault-lessons.json'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    pack = gettingStarted;
  }
}
let taxonomy = { version: 1, partsOfSpeech: [] };
if (!fixture) {
  const directory = 'content/semantic-classification-v1/';
  taxonomy = JSON.parse(await read(directory + 'taxonomy.json'));
  const semantic = prepareClassification(JSON.parse(await read(directory + 'words.json')), taxonomy, catalog);
  catalog = semantic.catalog;
  adaptContent(pack, catalog); // Validate existing complete lessons before filling missing entries.
  const complete = new Set(pack.words.map(w => w.id));
  pack = { ...pack, contentVersion: pack.contentVersion === 'unreleased' ? 'core-classification-v1' : pack.contentVersion,
    words: [...pack.words, ...semantic.words.filter(w => !complete.has(w.id))] };
}
adaptContent(pack, catalog);

const assets = {
  'data/catalog.json': JSON.stringify(catalog),
  'data/lessons.json': JSON.stringify(pack),
  'data/taxonomy.json': JSON.stringify(taxonomy),
  'data/SOURCES.md': await read('data/SOURCES.md'),
};
for (const name of await readdir(file('app/src/'))) assets[name] = await read(`app/src/${name}`);

const html = await read('app/index.html');
const worker = await read('app/sw.js');
const manifest = await read('app/manifest.webmanifest');
const icons = await readdir(file('app/icons/'));
const hash = createHash('sha256');
for (const [key, data] of Object.entries(assets)) hash.update(key).update(data);
hash.update(html).update(manifest).update(worker).update(String(fixture));
for (const name of icons) hash.update(name).update(await readFile(file(`app/icons/${name}`)));
const revision = hash.digest('hex').slice(0, 20);
const directory = `assets/${revision}`;
// Static hosts may redirect index.html, so precache the canonical navigation URL.
const paths = ['./', './manifest.webmanifest', ...icons.map((name) => `./icons/${name}`)];
await rm(out, { recursive: true, force: true });
await mkdir(new URL(`${directory}/data/`, out), { recursive: true });
for (const [name, content] of Object.entries(assets)) {
  const path = `./${directory}/${name}`;
  paths.push(path);
  await writeFile(new URL(path, out), content);
}
await cp(file('app/icons/'), new URL('icons/', out), { recursive: true });
await writeFile(new URL('index.html', out), html.replaceAll('__ASSETS__', directory)
  .replace('<body>', fixture ? '<body data-fixture="1">' : '<body>'));
await writeFile(new URL('manifest.webmanifest', out), manifest);
await writeFile(new URL('sw.js', out), worker.replace('__CACHE__', revision).replace('__PRECACHE__', JSON.stringify(paths)));
console.log(`${resolve(out.pathname)} — ${catalog.length}語、教材 ${pack.words.length}語、版 ${revision}`);
