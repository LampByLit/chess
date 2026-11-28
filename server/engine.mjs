import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { parseAnalysis, parseOption } from './parse.mjs'

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function createEngine(binary) {
  const child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'pipe'] })
  const lines = createInterface({ input: child.stdout })
  let waiter = null
  let queue = Promise.resolve()
  let dead = false
  const options = new Map()

  lines.on('line', (line) => {
    if (!waiter) return
    waiter.lines.push(line)
    if (waiter.done(line)) {
      const current = waiter
      waiter = null
      current.resolve(current.lines)
    }
  })

  child.on('exit', () => {
    dead = true
    if (waiter) {
      const current = waiter
      waiter = null
      current.reject(new Error('Stockfish exited'))
    }
  })

  function send(command, done, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      if (dead) {
        reject(new Error('Stockfish is not running'))
        return
      }
      const timer = setTimeout(() => {
        if (waiter) {
          waiter = null
          reject(new Error(`Stockfish timed out after ${command}`))
        }
      }, timeoutMs)
      waiter = {
        lines: [],
        done,
        resolve: (value) => {
          clearTimeout(timer)
          resolve(value)
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        },
      }
      child.stdin.write(`${command}\n`)
    })
  }

  function enqueue(task) {
    const run = queue.then(task, task)
    queue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  async function setOption(name, value) {
    if (!options.has(name)) return
    await send(`setoption name ${name} value ${value}`, (line) => line === 'readyok')
    // setoption does not answer. The caller follows with isready.
  }

  async function ready() {
    await send('isready', (line) => line === 'readyok')
  }

  async function applyStrength(elo) {
    const eloOption = options.get('UCI_Elo')
    const skill = options.get('Skill Level')
    if (elo == null || (eloOption?.max != null && elo >= eloOption.max)) {
      if (options.has('UCI_LimitStrength')) {
        child.stdin.write('setoption name UCI_LimitStrength value false\n')
      }
      if (skill) child.stdin.write(`setoption name Skill Level value ${skill.max ?? 20}\n`)
      await ready()
      return
    }
    if (eloOption && options.has('UCI_LimitStrength')) {
      const value = clamp(Math.round(elo), eloOption.min ?? 1320, eloOption.max ?? 3190)
      child.stdin.write('setoption name UCI_LimitStrength value true\n')
      child.stdin.write(`setoption name UCI_Elo value ${value}\n`)
      await ready()
      return
    }
    if (skill) {
      const min = skill.min ?? 0
      const max = skill.max ?? 20
      const mapped = clamp(Math.round(((elo - 1320) / (3190 - 1320)) * max), min, max)
      child.stdin.write(`setoption name Skill Level value ${mapped}\n`)
      await ready()
    }
  }

  async function go(fen, { elo, multipv, movetime }) {
    child.stdin.write(`setoption name MultiPV value ${multipv}\n`)
    await applyStrength(elo)
    const output = await send(`position fen ${fen}\ngo movetime ${movetime}`, (line) => line.startsWith('bestmove'), movetime + 15000)
    return parseAnalysis(output)
  }

  let booted = false
  const readyEngine = (async () => {
    const intro = await send('uci', (line) => line === 'uciok', 30000)
    for (const line of intro) {
      const option = parseOption(line)
      if (option) options.set(option.name, option)
    }
    if (options.has('Threads')) child.stdin.write('setoption name Threads value 1\n')
    if (options.has('Hash')) child.stdin.write('setoption name Hash value 16\n')
    await ready()
    child.stdin.write('ucinewgame\n')
    await ready()
    booted = true
  })()

  return {
    ready: readyEngine,
    get booted() {
      return booted
    },
    analyze(fen, multipv = 4) {
      return enqueue(async () => {
        await readyEngine
        return go(fen, { elo: null, multipv, movetime: 650 })
      })
    },
    best(fen, elo) {
      return enqueue(async () => {
        await readyEngine
        const lines = await go(fen, { elo, multipv: 1, movetime: 450 })
        return lines[0]?.move ?? ''
      })
    },
    close() {
      child.stdin.write('quit\n')
    },
  }
}
