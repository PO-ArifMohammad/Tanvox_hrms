/** Reusable list helpers. Each takes a callback that says which value to use. */

export function groupBy<T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

/** One item per key; a later item with the same key replaces an earlier one. */
export const indexBy = <T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T> => new Map(items.map((item) => [keyOf(item), item]));

export const sumBy = <T>(items: readonly T[], valueOf: (item: T) => number): number => items.reduce((sum, item) => sum + valueOf(item), 0);

export const countWhere = <T>(items: readonly T[], matches: (item: T) => boolean): number => items.reduce((n, item) => (matches(item) ? n + 1 : n), 0);

/** Rounded average; 0 for an empty list. */
export const averageOf = <T>(items: readonly T[], valueOf: (item: T) => number): number => (items.length ? Math.round(sumBy(items, valueOf) / items.length) : 0);

export const unique = <T>(items: readonly T[]): T[] => [...new Set(items)];
