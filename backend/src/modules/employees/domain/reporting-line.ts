/**
 * Guards the reporting tree against cycles: an employee cannot (indirectly) report to
 * themselves. `managerOf` returns the current manager id for an employee id.
 */
export async function createsCycle(
  employeeId: string,
  proposedManagerId: string,
  managerOf: (id: string) => Promise<string | null>,
): Promise<boolean> {
  let cursor: string | null = proposedManagerId;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === employeeId) return true;
    if (seen.has(cursor)) return true;
    seen.add(cursor);
    cursor = await managerOf(cursor);
  }
  return false;
}
