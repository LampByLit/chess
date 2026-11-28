/** Pull the latest MultiPV lines out of a Stockfish info dump. Scores are from the side to move. */
export function parseAnalysis(lines) {
  const byPv = new Map()
  for (const line of lines) {
    if (!line.startsWith('info ') || !line.includes(' pv ')) continue
    const multipv = / multipv (\d+)/.exec(line)
    const pv = / pv (.+)$/.exec(line)
    const cp = / score cp (-?\d+)/.exec(line)
    const mate = / score mate (-?\d+)/.exec(line)
    if (!pv) continue
    const moves = pv[1].trim().split(/\s+/)
    if (moves.length === 0 || !moves[0]) continue
    const index = multipv ? Number(multipv[1]) : 1
    let score = 0
    if (mate) score = Number(mate[1]) > 0 ? 10000 : -10000
    else if (cp) score = Number(cp[1])
    byPv.set(index, { move: moves[0], cp: score, pv: moves })
  }
  return [...byPv.entries()].sort((a, b) => a[0] - b[0]).map((entry) => entry[1])
}

export function parseOption(line) {
  const name = /option name (.+?) type /.exec(line)
  if (!name) return null
  const min = / min (-?\d+)/.exec(line)
  const max = / max (-?\d+)/.exec(line)
  return {
    name: name[1],
    min: min ? Number(min[1]) : null,
    max: max ? Number(max[1]) : null,
  }
}
