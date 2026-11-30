import { ensureCouncilOffered } from './reign'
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
    if (!parsed.hints || typeof parsed.hints !== 'object') parsed.hints = {}
    if (!Array.isArray(parsed.spentHints)) parsed.spentHints = []
    if (!parsed.consultUses || typeof parsed.consultUses !== 'object') parsed.consultUses = {}
    if (typeof parsed.shownHintId !== 'string') parsed.shownHintId = ''
    if (typeof parsed.councilAct !== 'string') parsed.councilAct = ''
    if (!Array.isArray(parsed.councilOffered)) parsed.councilOffered = []
    ensureCouncilOffered(parsed as Reign)
    if (typeof parsed.handNamed !== 'boolean') {
      parsed.handNamed = parsed.phase !== 'council' && typeof parsed.handId === 'string' && parsed.handId !== ''
      if (parsed.phase === 'council') parsed.handId = ''
    }
    if (typeof parsed.accent !== 'number') parsed.accent = Math.abs(parsed.seed ?? 1) % 360
    return parsed as Reign
  } catch {
    return null
  }
}

export function clearReign() {
  localStorage.removeItem(KEY)
}
