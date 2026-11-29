import { Chess, type Square } from 'chess.js'
import { useEffect, useState } from 'react'

const FILES = 'abcdefgh'
const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }

type Actor = { key: string; n: number; color: 'w' | 'b'; type: string; square: string }

function piecesOf(fen: string) {
  const chess = new Chess(fen)
  const list: { color: 'w' | 'b'; type: string; square: string }[] = []
  for (const file of FILES) {
    for (const rank of '12345678') {
      const square = `${file}${rank}`
      const piece = chess.get(square as Square)
      if (piece) list.push({ color: piece.color, type: piece.type, square })
    }
  }
  return list
}

function squareDist(from: string, to: string) {
  if (!from || !to) return 100
  const file = from.charCodeAt(0) - to.charCodeAt(0)
  const rank = Number(from[1]) - Number(to[1])
  return file * file + rank * rank
}

function assign(prev: Actor[], fen: string): Actor[] {
  let needed: { color: 'w' | 'b'; type: string; square: string }[]
  try {
    needed = piecesOf(fen)
  } catch {
    return prev
  }
  const pool = prev.map((actor) => ({ ...actor }))
  const used = new Set<Actor>()
  const next: Actor[] = []
  const open: { color: 'w' | 'b'; type: string; square: string }[] = []
  for (const spec of needed) {
    const stay = pool.find(
      (actor) => !used.has(actor) && actor.square === spec.square && actor.color === spec.color && actor.type === spec.type,
    )
    if (!stay) {
      open.push(spec)
      continue
    }
    used.add(stay)
    next.push(stay)
  }
  let seq = pool.reduce((max, actor) => Math.max(max, actor.n), 0)
  for (const spec of open) {
    const matches = pool
      .filter((actor) => !used.has(actor) && actor.color === spec.color && actor.type === spec.type)
      .sort((a, b) => squareDist(a.square, spec.square) - squareDist(b.square, spec.square))
    const actor = matches[0]
    if (actor) {
      used.add(actor)
      actor.square = spec.square
      next.push(actor)
      continue
    }
    seq += 1
    next.push({ key: `${spec.color}${spec.type}${seq}`, n: seq, color: spec.color, type: spec.type, square: spec.square })
  }
  return next
}

function place(square: string) {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return { left: `${file * 12.5}%`, top: `${(7 - rank) * 12.5}%` }
}

export function FlatBoard({
  fen,
  selected,
  marks,
  disabled,
  onSquare,
}: {
  fen: string
  selected: string
  marks: string[]
  disabled: boolean
  onSquare: (square: string) => void
}) {
  const [actors, setActors] = useState<Actor[]>(() => assign([], fen))
  const [live, setLive] = useState(false)
  useEffect(() => {
    setActors((prev) => assign(prev, fen))
  }, [fen])
  useEffect(() => {
    const frame = requestAnimationFrame(() => setLive(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  let chess: Chess | null = null
  try {
    chess = new Chess(fen)
  } catch {
    chess = null
  }
  const targets = new Set<string>()
  if (chess && selected && !disabled) {
    for (const move of chess.moves({ square: selected as Square, verbose: true })) targets.add(move.to)
  }

  return (
    <div className={`flat-board${live ? ' live' : ''}`} aria-label="Chessboard">
      {FILES.split('').flatMap((file, fileIndex) =>
        '12345678'.split('').map((rank) => {
          const square = `${file}${rank}`
          const dark = (fileIndex + Number(rank)) % 2 === 1
          const classes = ['flat-sq', dark ? 'dark' : 'light']
          if (square === selected) classes.push('selected')
          if (marks.includes(square)) classes.push('marked')
          return (
            <button
              key={square}
              type="button"
              className={classes.join(' ')}
              style={{ gridColumn: fileIndex + 1, gridRow: 8 - Number(rank) + 1 }}
              disabled={disabled}
              onClick={() => onSquare(square)}
            >
              {file === 'a' ? <i className="coord rank">{rank}</i> : null}
              {rank === '1' ? <i className="coord file">{file}</i> : null}
              {targets.has(square) ? <i className="dot" /> : null}
            </button>
          )
        }),
      )}
      {actors.map((actor) => (
        <span key={actor.key} className={`flat-piece ${actor.color}`} style={place(actor.square)}>
          {GLYPH[actor.type] ?? ''}
        </span>
      ))}
    </div>
  )
}
