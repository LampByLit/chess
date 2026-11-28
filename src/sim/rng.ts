export interface Rng {
  next(): number
  int(n: number): number
  pick<T>(items: readonly T[]): T
  readonly state: number
}

/** Deterministic generator. The reign stores `state` so a saved game continues the same sequence. */
export function createRng(state: number): Rng {
  let s = state >>> 0 || 1
  return {
    next() {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      return s / 4294967296
    },
    int(n: number) {
      return Math.floor(this.next() * n)
    },
    pick<T>(items: readonly T[]): T {
      return items[this.int(items.length)] as T
    },
    get state() {
      return s
    },
  }
}
