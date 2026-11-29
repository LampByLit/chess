import type { Reign } from './types'

const KEY = 'court-chess-reign-v1'

export function saveReign(reign: Reign) {
  localStorage.setItem(KEY, JSON.stringify(reign))
}

export function loadReign(): Reign | null {
  const raw = localStorage.getItem(KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<Reign>
    if (parsed.version !== 1 || !Array.isArray(parsed.people) || !Array.isArray(parsed.events)) return null
    if (typeof parsed.playerName !== 'string' || parsed.playerName.trim() === '') parsed.playerName = 'The sovereign'
    return parsed as Reign
  } catch {
    return null
  }
}

export function clearReign() {
  localStorage.removeItem(KEY)
}
