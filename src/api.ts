import type { EngineLine } from './sim/types'

export class ApiError extends Error {}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) throw new ApiError(data.error || 'The court could not answer.')
  return data as T
}

export function analyze(fen: string): Promise<{ lines: EngineLine[] }> {
  return post('/api/analyze', { fen, multipv: 4 })
}

export function enemyReply(fen: string, elo: number): Promise<{ move: string; lines: EngineLine[] }> {
  return post('/api/reply', { fen, elo })
}

export function speak(body: {
  dossier: string
  person: string
  messages: { role: 'user' | 'assistant'; content: string }[]
  wordsUsed: number
  actLine: string
}): Promise<{ reply: string; words: number; closed: boolean }> {
  return post('/api/discourse', body)
}
