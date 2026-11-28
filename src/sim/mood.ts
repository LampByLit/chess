import type { Mood, Person, Reign } from './types'

export function worstGrievance(person: Person): number {
  return Object.values(person.grievance).reduce((max, value) => Math.max(max, value), 0)
}

/** OpenDungeons-style modifiers summed into one mood. Each modifier is a court fact. */
export function moodScore(person: Person, reign: Reign): number {
  let score = worstGrievance(person)
  if (person.lives <= 1) score += 8
  score += Math.min(6, person.ignoredStreak) * 2
  score += Math.min(4, person.battlesSinceHeeded)
  if (person.scars > 0) score += 2
  if (reign.overmightyId && reign.overmightyId !== person.id) score += 3
  if (person.exiled) score += 6
  return score
}

export function moodLevel(person: Person, reign: Reign): Mood {
  const score = moodScore(person, reign)
  if (score <= 3) return 'happy'
  if (score <= 7) return 'neutral'
  if (score <= 12) return 'upset'
  if (score <= 18) return 'angry'
  return 'furious'
}

export function rivalId(person: Person): string {
  let best = ''
  let heat = 0
  for (const [id, value] of Object.entries(person.grievance)) {
    if (value > heat) {
      heat = value
      best = id
    }
  }
  return best
}
