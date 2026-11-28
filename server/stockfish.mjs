import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export function findStockfish() {
  const fromEnv = process.env.STOCKFISH_PATH
  if (fromEnv && existsSync(fromEnv)) return fromEnv
  const bundled = [
    resolve(root, 'stockfish/stockfish/stockfish-windows-x86-64-universal.exe'),
    resolve(root, 'stockfish/stockfish/src/stockfish.exe'),
    resolve(root, 'stockfish/stockfish/src/stockfish'),
    '/usr/local/bin/stockfish',
    '/usr/games/stockfish',
    '/usr/bin/stockfish',
  ]
  for (const candidate of bundled) {
    if (existsSync(candidate)) return candidate
  }
  try {
    const which = process.platform === 'win32' ? 'where.exe' : 'which'
    const found = execFileSync(which, ['stockfish'], { encoding: 'utf8' })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && existsSync(line))
    if (found) return found
  } catch {
    /* Stockfish is not on PATH. */
  }
  return ''
}

export function loadEnvFile() {
  if (!existsSync('.env')) return
  const text = readFileSync('.env', 'utf8')
  for (const line of text.split(/\r?\n/)) {
    const match = /^([^#=\s]+)\s*=\s*(.*)$/.exec(line)
    if (!match) continue
    const key = match[1]
    if (!key || process.env[key] != null) continue
    process.env[key] = match[2].replace(/^["']|["']$/g, '')
  }
}
