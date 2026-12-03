// Import the authored semantic classification without changing original word IDs or meanings.
export function prepareClassification(source, taxonomy, catalog) {
  if (source?.schemaVersion !== 1 || taxonomy?.version !== 1 || !Array.isArray(source.words) || !Array.isArray(taxonomy.partsOfSpeech)) throw new Error('意味分類の形式が不正です');
  const original = new Map(catalog.map(e => [e.id,e]));
  const categories = new Set(taxonomy.partsOfSpeech.flatMap(p => p.groups.flatMap(g => g.categories.map(c => c.id))));
  const seen = new Set(), orders = new Set();
  const records = source.words.map(row => {
    const id = row.section + ':' + row.id;
    const entry = original.get(id);
    if (!entry || seen.has(id) || entry.headword !== row.word || !Array.isArray(row.cores) ||
        row.cores.some(c => typeof c !== 'string' || !c.trim()) || !categories.has(row.primaryCategory) ||
        !Array.isArray(row.secondaryCategories) || row.secondaryCategories.some(c => !categories.has(c)) ||
        !Number.isInteger(row.order) || row.order < 1 || row.order > catalog.length || orders.has(row.order)) {
      throw new Error('意味分類の不整合: ' + id);
    }
    seen.add(id); orders.add(row.order);
    return { entry, row };
  });
  if (seen.size !== catalog.length) throw new Error('意味分類の収録語数が一致しません');
  const lookup = new Map(records.map(({entry,row}) => [entry.id,row]));
  return {
    catalog: catalog.map(e => ({ ...e, semanticCategory: lookup.get(e.id).primaryCategory, semanticOrder: lookup.get(e.id).order, secondaryCategories: lookup.get(e.id).secondaryCategories })),
    words: records.filter(({row}) => row.cores.length).map(({entry,row}) => ({ ...entry, core: row.cores.join(' ／ '), senses: [], stage: 'core-only' })),
  };
}
export function semanticEntries(catalog, id) {
  if (!id) return [];
  return catalog.filter(e => e.semanticCategory && (e.semanticCategory === id ||
    (id.length === 1 && e.semanticCategory.startsWith(id)) ||
    (id.length === 3 && e.semanticCategory.startsWith(id + '.'))))
    .sort((a,b) => a.semanticOrder - b.semanticOrder);
}
export function semanticNodes(taxonomy) {
  return (taxonomy?.partsOfSpeech || []).flatMap(p => [
    { id:p.id,label:p.label,children:p.displayDepth === 1 ? [] : p.groups.map(g=>g.id),parent:null },
    ...p.groups.flatMap(g => [
      { id:g.id,label:g.label,children:g.categories.map(c=>c.id),parent:p.id },
      ...g.categories.map(c=>({ id:c.id,label:c.label,children:[],parent:g.id })),
    ]),
  ]);
}
export function displayCategory(taxonomy, category) {
  const part = taxonomy?.partsOfSpeech?.find(p => category?.startsWith(p.id));
  return part?.displayDepth === 1 ? part.id : category;
}
