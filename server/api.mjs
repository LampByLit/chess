import { Chess } from 'chess.js'

function countWords(text) {
  const words = text.trim().match(/\S+/g)
  return words ? words.length : 0
}

function trimWords(text, limit) {
  if (limit <= 0) return ''
  const words = text.trim().match(/\S+/g) ?? []
  return words.slice(0, limit).join(' ')
}

function send(res, status, payload) {
  const data = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
  })
  res.end(data)
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
      if (body.length > 120_000) {
        reject(new Error('The request is too large.'))
        req.destroy()
      }
    })
    req.on('end', () => {
      if (!body) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(body))
      } catch {
        reject(new Error('The request was not JSON.'))
      }
    })
    req.on('error', reject)
  })
}

async function discourse(body) {
  const key = process.env.DEEPSEEK_API_KEY
  if (!key) {
    return {
      status: 503,
      payload: {
        error: 'DEEPSEEK_API_KEY is not set. The Hand can still carry orders; only the spoken reply needs the key.',
      },
    }
  }
  const messages = Array.isArray(body.messages) ? body.messages : []
  const spoken = messages.filter((message) => message && (message.role === 'user' || message.role === 'assistant'))
  if (spoken.length === 0 || spoken.length > 8) {
    return { status: 400, payload: { error: 'A discourse holds at most eight messages.' } }
  }
  const wordsUsed = Number(body.wordsUsed) || 0
  const remaining = 512 - wordsUsed
  if (spoken.length >= 8 || remaining <= 0) {
    return { status: 200, payload: { reply: '', words: wordsUsed, closed: true } }
  }
  const dossier = String(body.dossier ?? '').slice(0, 12000)
  const person = String(body.person ?? 'the Hand').slice(0, 80)
  const actLine = String(body.actLine ?? '').slice(0, 600)
  const system = [
    `You are ${person}, the Hand, in private discourse with the sovereign.`,
    'Speak only from the dossier. You decide no deaths, no promotions, no chess moves, and no treaties.',
    'If the dossier or the order says the chronicle accepted a command, that command is already done.',
    'If an order was refused, say that you could not carry it.',
    `You have ${remaining} words left in this discourse.`,
    dossier,
    actLine ? `The order just spoken, and its result: ${actLine}` : '',
  ]
    .filter(Boolean)
    .join('\n')
  const chat = spoken.slice(-7).map((message) => ({
    role: message.role === 'assistant' ? 'assistant' : 'user',
    content: String(message.content ?? '').slice(0, 2000),
  }))
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      temperature: 0.7,
      max_tokens: Math.min(700, remaining * 2),
      messages: [{ role: 'system', content: system }, ...chat],
    }),
  })
  if (!response.ok) {
    return { status: 502, payload: { error: 'Deepseek did not answer the Hand.' } }
  }
  const data = await response.json()
  const raw = data?.choices?.[0]?.message?.content ?? ''
  const reply = trimWords(String(raw), remaining)
  const words = wordsUsed + countWords(reply)
  return {
    status: 200,
    payload: { reply, words, closed: spoken.length >= 7 || words >= 512 },
  }
}

export function createApi(engine) {
  return async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (req.method === 'GET' && url.pathname === '/api/health') {
      send(res, engine ? 200 : 503, { ok: Boolean(engine), engine: Boolean(engine?.booted) })
      return
    }
    if (req.method !== 'POST') {
      send(res, 404, { error: 'Not found.' })
      return
    }
    let body
    try {
      body = await readJson(req)
    } catch (error) {
      send(res, 400, { error: error instanceof Error ? error.message : 'Bad request.' })
      return
    }
    try {
      if (url.pathname === '/api/discourse') {
        const result = await discourse(body)
        send(res, result.status, result.payload)
        return
      }
      if (!engine) {
        send(res, 503, { error: 'Stockfish is not available. Set STOCKFISH_PATH.' })
        return
      }
      if (url.pathname === '/api/analyze') {
        const lines = await engine.analyze(String(body.fen ?? ''), Number(body.multipv) || 4)
        send(res, 200, { lines })
        return
      }
      if (url.pathname === '/api/reply') {
        const chess = new Chess(String(body.fen ?? ''))
        if (chess.isGameOver()) {
          send(res, 200, { move: '', fen: chess.fen(), over: true, mate: chess.isCheckmate(), lines: [] })
          return
        }
        const move = await engine.best(chess.fen(), Number(body.elo) || 2500)
        if (!move) {
          send(res, 502, { error: 'Stockfish returned no move.' })
          return
        }
        const played = chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
        if (!played) {
          send(res, 502, { error: 'Stockfish returned a move the rules refuse.' })
          return
        }
        const lines = chess.isGameOver() ? [] : await engine.analyze(chess.fen(), 4)
        send(res, 200, { move, fen: chess.fen(), over: chess.isGameOver(), mate: chess.isCheckmate(), lines })
        return
      }
      send(res, 404, { error: 'Not found.' })
    } catch (error) {
      send(res, 500, { error: error instanceof Error ? error.message : 'The engine failed.' })
    }
  }
}
