// Join the authored classification to the catalog by original word ID.
export function prepareClassification(source, taxonomy, catalog) {
  if (source?.schemaVersion !== 1 || taxonomy?.version !== 1 || !Array.isArray(source.words) || !Array.isArray(taxonomy.partsOfSpeech)) throw new Error('意味分類の形式が不正です');
  const original = new Map(catalog.map(e => [e.id,e]));
  const categories = new Set(taxonomy.partsOfSpeech.flatMap(p => p.groups.flatMap(g => g.categories.map(c => c.id))));
  const assignments = new Map();
  const orders = new Set();
  for (const row of source.words) {
    const id = row.section + ':' + row.id;
    const entry = original.get(id);
    if (!entry || assignments.has(id) || entry.headword !== row.word || !categories.has(row.primaryCategory) ||
        !Array.isArray(row.secondaryCategories) || row.secondaryCategories.some(c => !categories.has(c)) ||
        !Number.isInteger(row.order) || row.order < 1 || row.order > catalog.length || orders.has(row.order)) {
      throw new Error('意味分類の不整合: ' + id);
    }
    assignments.set(id, row);
    orders.add(row.order);
  }
  if (assignments.size !== catalog.length) throw new Error('意味分類の収録語数が一致しません');
  return catalog.map(entry => {
    const { primaryCategory, order, secondaryCategories } = assignments.get(entry.id);
    return { ...entry, semanticCategory:primaryCategory, semanticOrder:order, secondaryCategories };
  });
}

export function indexClassification(taxonomy, catalog) {
  const nodes = new Map();
  const roots = [];
  const display = new Map();
  const labels = new Map();
  const add = (item, parent = null) => {
    const node = { id:item.id, label:item.label, parent, children:[], words:[] };
    nodes.set(node.id,node);
    (parent ? parent.children : roots).push(node);
    return node;
  };
  for (const part of taxonomy.partsOfSpeech) {
    const root = add(part);
    for (const group of part.groups) {
      const branch = part.displayDepth === 1 ? root : add(group,root);
      for (const category of group.categories) {
        labels.set(category.id,category.label);
        display.set(category.id, part.displayDepth === 1 ? root : add(category,branch));
      }
    }
  }

  const ordered = catalog.filter(entry => display.has(entry.semanticCategory))
    .sort((a,b) => a.semanticOrder - b.semanticOrder);
  for (const entry of ordered) {
    for (let node = display.get(entry.semanticCategory); node; node = node.parent) node.words.push(entry);
  }

  return { nodes, roots, display, labels, ordered };
}

export function categoryTrail(node) {
  const trail = [];
  for (; node; node = node.parent) trail.unshift(node);
  return trail;
}
