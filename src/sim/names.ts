import type { Rng } from './rng'

const ONSET = ['br', 'c', 'd', 'f', 'g', 'h', 'l', 'm', 'n', 'r', 's', 't', 'v', 'st', 'w']
const VOWEL = ['a', 'e', 'i', 'o', 'u', 'ea', 'ou']
const CODA = ['n', 'l', 'r', 's', 'm', 'th', 'nd', '']

function syllable(rng: Rng): string {
  return rng.pick(ONSET) + rng.pick(VOWEL) + rng.pick(CODA)
}

export function inventName(rng: Rng, used: Set<string>): string {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const raw = syllable(rng) + syllable(rng)
    const name = raw.charAt(0).toUpperCase() + raw.slice(1)
    if (!used.has(name)) {
      used.add(name)
      return name
    }
  }
  const fallback = `Kin${used.size + 1}`
  used.add(fallback)
  return fallback
}
