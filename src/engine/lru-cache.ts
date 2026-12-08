// A small least-recently-used cache. `onEvict` runs for every value that
// leaves the cache (eviction, overwrite or clear), so owners of resources
// such as object URLs can release them in one place.

export class LruCache<V> {
  private readonly entries = new Map<string, V>();
  private readonly max: number;
  private readonly onEvict: (value: V) => void;

  constructor(max: number, onEvict: (value: V) => void = () => {}) {
    if (!Number.isInteger(max) || max < 1) throw new RangeError(`cache size must be a positive integer, got ${max}`);
    this.max = max;
    this.onEvict = onEvict;
  }

  get size(): number {
    return this.entries.size;
  }

  /** Returns the value and marks it as most recently used. */
  get(key: string): V | undefined {
    const value = this.entries.get(key);
    if (value === undefined) return undefined;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  set(key: string, value: V): void {
    const old = this.entries.get(key);
    this.entries.delete(key);
    if (old !== undefined && old !== value) this.onEvict(old);
    this.entries.set(key, value);
    while (this.entries.size > this.max) {
      const [oldestKey, oldest] = this.entries.entries().next().value as [string, V];
      this.entries.delete(oldestKey);
      this.onEvict(oldest);
    }
  }

  clear(): void {
    const values = [...this.entries.values()];
    this.entries.clear();
    values.forEach(this.onEvict);
  }
}
