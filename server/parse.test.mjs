import { describe, expect, it } from 'vitest'
import { parseAnalysis, parseOption } from './parse.mjs'

describe('stockfish output', () => {
  it('keeps the latest line for each multipv', () => {
    const lines = [
      'info depth 8 seldepth 10 multipv 1 score cp 32 nodes 100 pv e2e4 e7e5',
      'info depth 8 multipv 2 score cp 20 pv d2d4',
      'info depth 9 multipv 1 score cp 35 pv e2e4 e7e5 g1f3',
      'bestmove e2e4 ponder e7e5',
    ]
    const parsed = parseAnalysis(lines)
    expect(parsed).toHaveLength(2)
    expect(parsed[0]).toMatchObject({ move: 'e2e4', cp: 35 })
    expect(parsed[1].move).toBe('d2d4')
  })

  it('reads the elo spin range', () => {
    const option = parseOption('option name UCI_Elo type spin default 1320 min 1320 max 3190')
    expect(option).toEqual({ name: 'UCI_Elo', min: 1320, max: 3190 })
  })
})
