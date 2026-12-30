import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createTicket, examples, TicketError, updateTicket } from './model.js'

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/model.js', ['model.js', 'text/javascript']],
])
const endpoint = '/api/chamados'

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(body))
}

async function readBody(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new TicketError('Use Content-Type application/json.', 415)
  }
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > 8192) throw new TicketError('Corpo muito grande.', 413)
    chunks.push(chunk)
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error()
    return body
  } catch {
    throw new TicketError('Envie um objeto JSON válido.')
  }
}

export function startServer(database = ':memory:') {
  const db = new DatabaseSync(database)
  db.exec('CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY, data TEXT NOT NULL)')
  const read = db.prepare('SELECT data FROM tickets WHERE id = ?')
  const list = db.prepare('SELECT data FROM tickets ORDER BY id DESC')
  const next = db.prepare('SELECT MAX(id) + 1 AS id FROM tickets')
  const insert = db.prepare('INSERT INTO tickets (id, data) VALUES (?, ?)')
  const update = db.prepare('UPDATE tickets SET data = ? WHERE id = ?')
  const add = ticket => insert.run(ticket.id, JSON.stringify(ticket))

  // Cada gravação inclui o histórico na mesma transação.
  function transaction(write) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = write()
      db.exec('COMMIT')
      return result
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  transaction(() => {
    if (!next.get().id) examples().forEach(add)
  })

  function get(id) {
    const row = read.get(id)
    if (!row) throw new TicketError('Chamado não encontrado.', 404)
    return JSON.parse(row.data)
  }

  const server = createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url, 'http://localhost')
      const method = request.method
      const asset = assets.get(pathname)
      if (asset && method === 'GET') {
        const [file, type] = asset
        const content = readFileSync(new URL(file, import.meta.url))
        response.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-cache' })
        return response.end(content)
      }
      if (pathname === endpoint) {
        if (method === 'GET') return json(response, 200, list.all().map(row => JSON.parse(row.data)))
        if (method === 'POST') {
          const input = await readBody(request)
          const ticket = transaction(() => {
            const item = createTicket(next.get().id, input)
            add(item)
            return item
          })
          return json(response, 201, ticket)
        }
        throw new TicketError('Método não permitido.', 405)
      }
      const match = pathname.match(/^\/api\/chamados\/(\d+)$/)
      if (!match) throw new TicketError('Página não encontrada.', 404)
      const id = Number(match[1])
      if (method === 'GET') return json(response, 200, get(id))
      if (method !== 'PATCH') throw new TicketError('Método não permitido.', 405)
      const { version, ...changes } = await readBody(request)
      const ticket = transaction(() => {
        const item = updateTicket(get(id), changes, version)
        update.run(JSON.stringify(item), id)
        return item
      })
      json(response, 200, ticket)
    } catch (err) {
      if (err instanceof TicketError) return json(response, err.status, { error: err.message })
      console.error(err)
      json(response, 500, { error: 'Falha ao processar o pedido.' })
    }
  })
  server.on('close', () => db.close())
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = new URL('./.dados/', import.meta.url)
  mkdirSync(folder, { recursive: true })
  const server = startServer(fileURLToPath(new URL('chamados.sqlite', folder)))
  server.listen(4331, '127.0.0.1', () => console.log('Central aberta em http://127.0.0.1:4331/'))
}
