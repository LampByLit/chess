import { Chess, type Square } from 'chess.js'
import { moodLevel, rivalId } from './mood'
import type { EngineLine, Person, Reign, Suggestion } from './types'

function sanOf(fen: string, uci: string): string {
  try {
    const chess = new Chess(fen)
    const moved = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    })
    return moved?.san ?? uci
  } catch {
    return uci
  }
}

export function occupantSquare(reign: Reign, id: string): string {
  return Object.entries(reign.occupants).find(([, who]) => who === id)?.[0] ?? ''
}

function bandFor(lines: EngineLine[], index: number): EngineLine[] {
  const start = Math.max(0, index - 1)
  const end = Math.min(lines.length, Math.max(index + 1, start + 1))
  const slice = lines.slice(start, Math.max(end, start + 1))
  return slice.length > 0 ? slice : lines.slice(0, 1)
}

function lineIndex(person: Person, attackerElo: number, count: number): number {
  const gap = Math.max(0, attackerElo - person.elo)
  return Math.min(count - 1, Math.round(gap / 120))
}

function plays(fen: string, uci: string) {
  try {
    const chess = new Chess(fen)
    return chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    })
  } catch {
    return null
  }
}

/** A legal move that walks the rival onto a square the enemy already attacks. */
export function endangeringMove(fen: string, from: string): string {
  if (!from) return ''
  const chess = new Chess(fen)
  const moves = chess.moves({ square: from as Square, verbose: true })
  for (const move of moves) {
    if (chess.isAttacked(move.to, 'b')) {
      return move.from + move.to + (move.promotion ?? '')
    }
  }
  return ''
}

function biasPick(person: Person, reign: Reign, options: EngineLine[]): EngineLine | undefined {
  if (options.length === 0) return undefined
  const fen = reign.fen
  if (person.bias === 'steward') {
    return [...options].sort((a, b) => b.cp - a.cp)[0]
  }
  if (person.bias === 'hawk') {
    const capture = options.find((line) => plays(fen, line.move)?.captured)
    return capture ?? [...options].sort((a, b) => a.cp - b.cp)[0]
  }
  if (person.bias === 'duelist') {
    const mine = occupantSquare(reign, person.id)
    const own = options.find((line) => line.move.slice(0, 2) === mine)
    return own ?? options[0]
  }
  const dogmatic = options.find((line) => {
    const moved = plays(fen, line.move)
    if (!moved) return false
    return moved.san === 'O-O' || moved.san === 'O-O-O' || moved.captured === 'q'
  })
  return dogmatic ?? options[0]
}

export function suggest(reign: Reign): Suggestion[] {
  const lines = reign.lastLines.filter((line) => line.move.length >= 4)
  if (lines.length === 0) return []
  const overmighty = reign.people.find((person) => person.id === reign.overmightyId)
  const raw: Suggestion[] = []

  for (const person of reign.people) {
    if (!person.alive || person.exiled || person.id === reign.sentAbroadId) continue
    const index = lineIndex(person, reign.attacker.elo, lines.length)
    const options = bandFor(lines, index)
    const chosen = biasPick(person, reign, options) ?? options[0]
    let uci = chosen?.move ?? ''
    let note: string = person.bias
    if (moodLevel(person, reign) === 'furious') {
      const danger = endangeringMove(reign.fen, occupantSquare(reign, rivalId(person)))
      if (danger) {
        uci = danger
        note = 'endangers a rival'
      }
    }
    if (!uci) continue
    raw.push({
      personId: person.id,
      uci,
      san: sanOf(reign.fen, uci),
      note,
      echo: false,
    })
  }

  if (!overmighty) return raw
  const lead = raw.find((item) => item.personId === overmighty.id)
  if (!lead) return raw
  return raw.map((item) => {
    const person = reign.people.find((entry) => entry.id === item.personId)
    if (!person || person.id === overmighty.id) return item
    const cowed =
      person.influence + 18 < overmighty.influence && !reign.privateCounsel.includes(person.id)
    if (!cowed) return item
    return {
      personId: person.id,
      uci: lead.uci,
      san: lead.san,
      note: `echoes ${overmighty.name}`,
      echo: true,
    }
  })
}
