/**
 * Changes what is already on screen before the server answers, and can put it back.
 *
 * `changes` is a list of [queryKey, update]; `update(old, input)` returns the new data. Every
 * loaded query whose key starts with `queryKey` is updated, so `update` must leave shapes it
 * does not recognise untouched.
 */
export async function showEarly(queryClient, changes, input) {
  const before = [];
  for (const [queryKey, update] of changes) {
    // A reload that is already on its way would overwrite the change with old data.
    await queryClient.cancelQueries({ queryKey });
    before.push(...queryClient.getQueriesData({ queryKey }));
    queryClient.setQueriesData({ queryKey }, (old) => (old === undefined ? old : update(old, input)));
  }
  return {
    // Newest first, so a query changed twice ends up as it was at the start.
    undo: () => before.reverse().forEach(([queryKey, data]) => queryClient.setQueryData(queryKey, data)),
  };
}

/** Lists come either as an array or as one page: { items, … }. */
const onRows = (change) => (old) => {
  if (Array.isArray(old)) return change(old);
  return Array.isArray(old?.items) ? { ...old, items: change(old.items) } : old;
};

/** Applies `patch` (an object, or row => object) to the row with this id. */
export const patchRow = (id, patch) => onRows((rows) => rows.map((r) => (r.id === id ? { ...r, ...(typeof patch === 'function' ? patch(r) : patch) } : r)));

export const dropRow = (id, key = 'id') => onRows((rows) => rows.filter((r) => r[key] !== id));
