import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { createApi } from './api.mjs'
import { createEngine } from './engine.mjs'
import { serveDist } from './static.mjs'
import { findStockfish, loadEnvFile } from './stockfish.mjs'

loadEnvFile()
const binary = findStockfish()
if (!binary) {
  console.error('Stockfish was not found. Set STOCKFISH_PATH.')
  process.exit(1)
}

const engine = createEngine(binary)
try {
  await engine.ready
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}

const api = createApi(engine)
const port = Number(process.env.PORT) || 8080
const dist = resolve('dist')
const server = createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname
  if (path.startsWith('/api/')) {
    api(req, res).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500)
        res.end()
      }
    })
    return
  }
  serveDist(req, res, dist)
})

server.listen(port, () => {
  console.log(`Court Chess Reign listening on ${port}`)
})
