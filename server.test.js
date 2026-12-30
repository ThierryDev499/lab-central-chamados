import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { startServer } from './server.js'
import { createTicket, updateTicket } from './model.js'

const input = { title: 'Teste de fila', description: 'Dados para a demonstração.' }

test('Abertura, movimentação e encerramento preservam a versão anterior', () => {
  const initial = createTicket(1, input)
  assert.equal(initial.stage, 'Novo')
  const changed = updateTicket(initial, { stage: 'Resolvido' }, 1)
  assert.equal(changed.stage, 'Resolvido')
  assert.equal(initial.stage, 'Novo')
  assert.equal(changed.history.length, 2)
  assert.equal(updateTicket(changed, { stage: 'Resolvido' }, 2), changed)
  assert.throws(() => updateTicket(changed, { stage: 'Novo' }, 1), { status: 409 })
})

test('A API cria, consulta, atualiza e rejeita alterações inválidas', async t => {
  const server = startServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/chamados'
  async function send(method, path, data, expected) {
    const response = await fetch(endpoint + path, {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    })
    assert.equal(response.status, expected)
    return response.json()
  }

  const samples = await send('GET', '', undefined, 200)
  assert.equal(samples.length, 6)
  await send('POST', '', { title: '   ' }, 400)
  await send('POST', '', { ...input, stage: 'Resolvido' }, 400)
  const ticket = await send('POST', '', input, 201)
  const path = '/' + ticket.id
  await send('PATCH', path, { stage: 'Inválida', version: 1 }, 400)
  await send('PATCH', path, { agent: 'Ana', queue: 'Sistemas', priority: 'Alta', version: 1 }, 200)
  await send('PATCH', path, { stage: 'Resolvido', version: 2 }, 200)
  await send('PATCH', path, { stage: 'Novo', version: 2 }, 409)
  const saved = await send('GET', path, undefined, 200)
  assert.equal(saved.stage, 'Resolvido')
  assert.equal(saved.agent, 'Ana')
  assert.equal(saved.history.length, 3)
  await send('GET', '/999999', undefined, 404)
  await send('DELETE', path, undefined, 405)
})
