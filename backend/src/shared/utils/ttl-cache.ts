/**
 * Small in-memory cache for data that is read on almost every request and rarely changes.
 *
 * - `get(key, load)` runs the `load` callback only when there is no fresh value.
 * - Callers that arrive together share one load instead of all querying the database.
 * - A failed load is never kept.
 * - The oldest entries are dropped past `maxEntries`, so memory stays bounded.
 */
export class TtlCache<T> {
  private readonly entries = new Map<string, { at: number; value: Promise<T> }>();

  constructor(private readonly ttlMs: number, private readonly maxEntries = 10_000, private readonly now: () => number = Date.now) {}

  get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.entries.get(key);
    if (hit && this.now() - hit.at < this.ttlMs) return hit.value;

    const entry = { at: this.now(), value: load() };
    this.entries.delete(key);
    this.entries.set(key, entry);
    if (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value!);
    entry.value.catch(() => {
      // Only forget this load: a newer one may already have taken its place.
      if (this.entries.get(key) === entry) this.entries.delete(key);
    });
    return entry.value;
  }

  delete(key: string) {
    this.entries.delete(key);
  }

  clear() {
    this.entries.clear();
  }
}
