const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
const cmp = (a, b) => (typeof a === 'string' || typeof b === 'string' ? collator.compare(String(a ?? ''), String(b ?? '')) : (a ?? 0) - (b ?? 0));

/** Returns a sorted copy. `get` extracts the sort value from an item; text sorts naturally (A–Z, 2 before 10). */
export const sortBy = (list, get, dir = 'asc') => {
  const m = dir === 'desc' ? -1 : 1;
  return [...list].sort((x, y) => m * cmp(get(x), get(y)));
};
