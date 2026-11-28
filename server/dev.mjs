import { createServer } from 'node:http'
import { createServer as createVite } from 'vite'
import { createApi } from './api.mjs'
import { createEngine } from './engine.mjs'
import { findStockfish, loadEnvFile } from './stockfish.mjs'

loadEnvFile()
const binary = findStockfish()
let engine = null
if (binary) {
  engine = createEngine(binary)
  try {
    await engine.ready
    console.log(`Stockfish: ${binary}`)
  } catch (error) {
    console.warn(error instanceof Error ? error.message : error)
    engine = null
  }
} else {
  console.warn('Stockfish was not found. The court will load. Set STOCKFISH_PATH to give it an engine.')
}

const api = createApi(engine)
const port = Number(process.env.PORT) || 8080
let vite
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
  if (!vite) {
    res.writeHead(503)
    res.end('Starting')
    return
  }
  vite.middlewares(req, res, () => {
    res.writeHead(404)
    res.end()
  })
})

vite = await createVite({
  server: { middlewareMode: true, hmr: { server } },
  appType: 'spa',
})

server.listen(port, () => {
  console.log(`Court Chess Reign dev server on http://localhost:${port}`)
})
