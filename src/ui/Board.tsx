import { Chess, type Square } from 'chess.js'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1']
const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }

export function Board({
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
  const chess = new Chess(fen)
  const targets = new Set(
    selected ? chess.moves({ square: selected as Square, verbose: true }).map((move) => move.to) : [],
  )
  return (
    <div className="board" role="grid" aria-label="Chessboard">
      {RANKS.flatMap((rank) =>
        FILES.map((file) => {
          const square = `${file}${rank}`
          const piece = chess.get(square as Square)
          const dark = (FILES.indexOf(file) + Number(rank)) % 2 === 1
          const className = [
            'square',
            dark ? 'dark' : 'light',
            selected === square ? 'selected' : '',
            targets.has(square as Square) ? 'target' : '',
            marks.includes(square) ? 'marked' : '',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={square}
              type="button"
              className={className}
              disabled={disabled}
              onClick={() => onSquare(square)}
            >
              {piece ? (
                <span className={piece.color === 'w' ? 'piece white' : 'piece black'}>{GLYPH[piece.type]}</span>
              ) : null}
              {file === 'a' ? <i className="coord rank">{rank}</i> : null}
              {rank === '1' ? <i className="coord file">{file}</i> : null}
            </button>
          )
        }),
      )}
    </div>
  )
}
