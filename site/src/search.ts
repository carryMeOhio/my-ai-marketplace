// Keyword search over the catalog: filler words dropped, light stemming,
// prefix and fuzzy matching, and name > description > body boosts.
import MiniSearch from 'minisearch';
import type { Item } from './lib';

const STOP = new Set(
  'i need want a an the for to of with me my is are that can you help find show looking some something please skill skills plugin plugins agent agents command commands hook hooks server servers it in on and do does how which what tool tools'.split(' '),
);

export function stem(w: string): string {
  return w.length > 4 ? w.replace(/(ions|ion|ing|ers|er|es|ed|s)$/, '') : w.replace(/s$/, '');
}

/** Lowercase, drop filler, stem. Returns null for words that should be ignored. */
export function processTerm(term: string): string | null {
  const t = term.toLowerCase();
  if (!t || STOP.has(t)) return null;
  return stem(t);
}

const tokenize = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function queryTerms(q: string): string[] {
  return [...new Set(tokenize(q).map(processTerm).filter((t): t is string => !!t))];
}

export function createSearch(items: Item[]) {
  const ms = new MiniSearch<Item>({
    fields: ['name', 'description', 'body', 'plugin', 'category'],
    storeFields: [],
    tokenize,
    processTerm,
  });
  ms.addAll(items);
  const byId = new Map(items.map((i) => [i.id, i]));

  /** Items ranked by relevance; an item must match at least half of the meaningful query words. */
  return (q: string): Item[] => {
    const terms = queryTerms(q);
    if (!terms.length) return items;
    const need = Math.ceil(terms.length / 2);
    return ms
      .search(q, {
        boost: { name: 6, description: 3, body: 1, plugin: 1, category: 1 },
        prefix: (t) => t.length > 1,
        fuzzy: (t) => (t.length > 7 ? 2 : t.length > 3 ? 1 : 0),
        combineWith: 'OR',
      })
      .filter((r) => r.queryTerms.length >= need)
      .map((r) => byId.get(r.id as string)!)
      .filter(Boolean);
  };
}
