import { agents, createTicket, examples, priorities, queues, stages, updateTicket } from './model.js'

const byId = id => document.getElementById(id)
const board = byId('board')
const editor = byId('editor')
const form = byId('form')
const summary = byId('summary')
const key = 'central-chamados-demo-v1'
const api = location.port === '4331' && ['localhost', '127.0.0.1'].includes(location.hostname)
const filters = { queue: queues, priority: priorities, agent: agents }
let tickets = []
let current = null
let busy = false

function options(select, values) {
  for (const value of values) select.add(new Option(value, value))
}

for (const [field, values] of Object.entries(filters)) {
  byId(field).add(new Option('Todos', ''))
  options(byId(field), values)
  options(byId('edit-' + field), values)
}
options(byId('stage'), stages)

async function request(path = '', method = 'GET', data) {
  const response = await fetch('./api/chamados' + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  const result = await response.json()
  if (!response.ok) {
    const error = new Error(result.error)
    error.status = response.status
    throw error
  }
  return result
}

function localTickets() {
  const saved = localStorage.getItem(key)
  return saved ? JSON.parse(saved) : examples()
}

async function load() {
  tickets = api ? await request() : localTickets()
  byId('mode').textContent = api ? 'API local · SQLite' : 'Demonstração · Neste navegador'
  byId('new').disabled = false
  render()
}

async function save(ticket, data) {
  if (api) {
    if (!ticket) return request('', 'POST', data)
    return request('/' + ticket.id, 'PATCH', { ...data, version: ticket.history.length })
  }
  const items = localTickets()
  const changed = ticket
    ? updateTicket(items.find(item => item.id === ticket.id), data, ticket.history.length)
    : createTicket(Math.max(...items.map(item => item.id)) + 1, data)
  localStorage.setItem(key, JSON.stringify([changed, ...items.filter(item => item.id !== changed.id)]))
  return changed
}

function open(ticket = null) {
  if (busy) return
  current = ticket
  form.reset()
  byId('editor-title').textContent = ticket ? 'Chamado #' + ticket.id : 'Novo chamado'
  byId('save').textContent = ticket ? 'Salvar alterações' : 'Criar chamado'
  byId('error').textContent = ''
  byId('stage-label').hidden = !ticket
  byId('stage').disabled = !ticket
  byId('history').hidden = !ticket
  byId('history').open = false
  byId('events').replaceChildren()
  byId('edit-priority').value = 'Média'
  if (ticket) {
    for (const name of ['title', 'description', 'queue', 'priority', 'agent', 'stage']) {
      form.elements.namedItem(name).value = ticket[name]
    }
    for (const event of ticket.history) {
      const li = document.createElement('li')
      li.textContent = new Date(event.at).toLocaleString('pt-BR') + ' · ' + event.message
      byId('events').append(li)
    }
  }
  editor.showModal()
}

function clearFilters() {
  byId('search').value = ''
  for (const field of Object.keys(filters)) byId(field).value = ''
}

async function submit(ticket, data) {
  if (busy) return
  busy = true
  byId('save').disabled = true
  byId('notice').textContent = ''
  try {
    const updated = await save(ticket, data)
    tickets = [updated, ...tickets.filter(item => item.id !== updated.id)].sort((a, b) => b.id - a.id)
    if (!ticket) clearFilters()
    editor.close()
    render()
    byId('notice').textContent = 'Chamado #' + updated.id + ' · ' + updated.stage
  } catch (error) {
    if (error.status === 409) {
      editor.close()
      await load().catch(reportLoadError)
    }
    const feedback = editor.open ? byId('error') : byId('notice')
    feedback.textContent = error.status ? error.message : 'Não foi possível salvar. Confira o acesso ao armazenamento.'
  } finally {
    busy = false
    byId('save').disabled = false
  }
}

function card(ticket) {
  const element = byId('card').content.firstElementChild.cloneNode(true)
  const fill = (name, text) => { element.querySelector('.' + name).textContent = text }
  fill('number', '#' + ticket.id)
  fill('priority', ticket.priority)
  fill('open', ticket.title)
  fill('queue', ticket.queue)
  fill('agent', ticket.agent)
  element.dataset.priority = ticket.priority
  element.querySelector('.open').addEventListener('click', () => open(ticket))
  const next = stages[stages.indexOf(ticket.stage) + 1] ?? stages[0]
  const move = element.querySelector('.move')
  move.textContent = { 'Em atendimento': 'Atender', 'Aguardando cliente': 'Aguardar', Resolvido: 'Resolver', Novo: 'Reabrir' }[next]
  move.setAttribute('aria-label', move.textContent + ' chamado #' + ticket.id)
  move.addEventListener('click', () => submit(ticket, { stage: next }))
  element.addEventListener('dragstart', event => {
    event.dataTransfer.setData('text/plain', String(ticket.id))
    event.dataTransfer.effectAllowed = 'move'
  })
  return element
}

function column(stage, items) {
  const section = document.createElement('section')
  section.className = 'column'
  const heading = document.createElement('h2')
  heading.textContent = stage
  const count = document.createElement('span')
  count.textContent = items.length
  heading.append(count)
  section.append(heading)
  for (const ticket of items) section.append(card(ticket))
  if (!items.length) {
    const empty = document.createElement('p')
    empty.textContent = 'Nenhum chamado'
    section.append(empty)
  }
  section.addEventListener('dragover', event => {
    event.preventDefault()
    section.classList.add('target')
  })
  section.addEventListener('dragleave', event => {
    if (!section.contains(event.relatedTarget)) section.classList.remove('target')
  })
  section.addEventListener('drop', event => {
    event.preventDefault()
    section.classList.remove('target')
    const id = Number(event.dataTransfer.getData('text/plain'))
    const ticket = tickets.find(item => item.id === id)
    if (ticket && ticket.stage !== stage) submit(ticket, { stage })
  })
  return section
}

function render() {
  const term = byId('search').value.trim().toLowerCase()
  const found = tickets.filter(ticket => {
    const text = ['#' + ticket.id, ticket.title, ticket.description].join(' ').toLowerCase()
    return text.includes(term) && Object.keys(filters).every(field => {
      const value = byId(field).value
      return !value || value === ticket[field]
    })
  })
  const openCount = found.filter(ticket => ticket.stage !== 'Resolvido').length
  summary.textContent = found.length + ' de ' + tickets.length + ' chamados · ' + openCount + ' em aberto'
  board.replaceChildren(...stages.map(stage => column(stage, found.filter(ticket => ticket.stage === stage))))
}

function reportLoadError() {
  byId('mode').textContent = 'Indisponível'
  byId('notice').textContent = 'Não foi possível carregar os chamados. Verifique a API ou o armazenamento do navegador.'
}

byId('new').addEventListener('click', () => open())
byId('cancel').addEventListener('click', () => editor.close())
byId('close').addEventListener('click', () => editor.close())
byId('clear').addEventListener('click', () => {
  clearFilters()
  render()
})
byId('search').addEventListener('input', render)
for (const field of Object.keys(filters)) byId(field).addEventListener('change', render)
form.addEventListener('submit', event => {
  event.preventDefault()
  submit(current, Object.fromEntries(new FormData(form)))
})
load().catch(reportLoadError)
