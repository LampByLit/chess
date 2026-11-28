import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, relative, resolve } from 'node:path'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

export function serveDist(req, res, dist) {
  const root = resolve(dist)
  const url = new URL(req.url ?? '/', 'http://localhost')
  const pathname = decodeURIComponent(url.pathname)
  const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
  const file = normalize(join(root, requested))
  const escaped = relative(root, file)
  if (escaped.startsWith('..') || escaped.includes('..')) {
    res.writeHead(400)
    res.end()
    return
  }
  let target = file
  if (!existsSync(target) || statSync(target).isDirectory()) target = join(root, 'index.html')
  if (!existsSync(target)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Build the client first.')
    return
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(target)] || 'application/octet-stream' })
  createReadStream(target).pipe(res)
}
