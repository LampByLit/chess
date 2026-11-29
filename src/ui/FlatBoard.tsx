import { Chess, type Square } from 'chess.js'
import { useEffect, useRef, useState } from 'react'

const FILES = 'abcdefgh'
const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
const MOVE_MS = 2600

type Actor = {
  key: string
  n: number
  color: 'w' | 'b'
  type: string
  square: string
  x: number
  y: number
  fromX: number
  fromY: number
  toX: number
  toY: number
  t0: number
  dur: number
}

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

function cell(square: string) {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return { x: file, y: 7 - rank }
}

function pose(actor: Actor, square: string, animate: boolean, now: number) {
  const at = cell(square)
  if (actor.square === square && actor.toX === at.x && actor.toY === at.y && actor.dur > 0) return
  const moved = actor.square !== square
  actor.square = square
  if (!moved || !animate) {
    actor.x = actor.fromX = actor.toX = at.x
    actor.y = actor.fromY = actor.toY = at.y
    actor.t0 = now
    actor.dur = 0
    return
  }
  actor.fromX = actor.x
  actor.fromY = actor.y
  actor.toX = at.x
  actor.toY = at.y
  actor.t0 = now
  actor.dur = MOVE_MS
}

function lay(prev: Actor[], fen: string, animate: boolean, now: number): Actor[] {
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
    pose(stay, spec.square, false, now)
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
      pose(actor, spec.square, animate, now)
      next.push(actor)
      continue
    }
    seq += 1
    const born = cell(spec.square)
    const fresh: Actor = {
      key: `${spec.color}${spec.type}${seq}`,
      n: seq,
      color: spec.color,
      type: spec.type,
      square: spec.square,
      x: born.x,
      y: born.y,
      fromX: born.x,
      fromY: born.y,
      toX: born.x,
      toY: born.y,
      t0: now,
      dur: 0,
    }
    next.push(fresh)
  }
  return next
}

function spot(actor: Actor, now: number) {
  const u = actor.dur <= 0 ? 1 : Math.min(1, (now - actor.t0) / actor.dur)
  const s = u * u * (3 - 2 * u)
  actor.x = actor.fromX + (actor.toX - actor.fromX) * s
  actor.y = actor.fromY + (actor.toY - actor.fromY) * s
  const hop = Math.sin(Math.PI * Math.min(u, 1)) * (actor.dur > 0 && u < 1 ? 0.22 : 0)
  return { x: actor.x, y: actor.y - hop, moving: u < 1 }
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
  const motion = useRef<Actor[]>(lay([], fen, false, 0))
  const [paint, setPaint] = useState(0)
  useEffect(() => {
    motion.current = lay(motion.current, fen, motion.current.length > 0, performance.now())
    let frame = 0
    const tick = (now: number) => {
      let moving = false
      for (const actor of motion.current) {
        if (spot(actor, now).moving) moving = true
      }
      setPaint((value) => value + 1)
      if (moving) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [fen])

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
    <div className="flat-board" aria-label="Chessboard" data-paint={paint}>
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
      {motion.current.map((actor) => {
        const at = spot(actor, performance.now())
        return (
          <span
            key={actor.key}
            className={at.moving ? `flat-piece ${actor.color} moving` : `flat-piece ${actor.color}`}
            style={{ transform: `translate(${at.x * 100}%, ${at.y * 100}%)` }}
          >
            {GLYPH[actor.type] ?? ''}
          </span>
        )
      })}
    </div>
  )
}
