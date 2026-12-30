// As regras de criação e atualização são as mesmas na API e na demonstração.
export const stages = ['Novo', 'Em atendimento', 'Aguardando cliente', 'Resolvido']
export const queues = ['Acessos', 'Sistemas', 'Infraestrutura']
export const priorities = ['Alta', 'Média', 'Baixa']
export const agents = ['Sem responsável', 'Ana', 'Bruno', 'Lia']

export class TicketError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

const fields = {
  title: 'Assunto',
  description: 'Descrição',
  queue: 'Fila',
  priority: 'Prioridade',
  agent: 'Responsável',
  stage: 'Etapa',
}

function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TicketError('Envie um objeto com os campos do chamado.')
  }
  for (const key of Object.keys(input)) {
    if (!Object.hasOwn(fields, key)) throw new TicketError('Campo desconhecido: ' + key)
  }
  const data = {}
  for (const [key, label] of Object.entries(fields)) {
    if (!(key in input)) continue
    const value = input[key]
    if (typeof value !== 'string' || !value.trim()) {
      throw new TicketError(label + ' precisa ser preenchido.')
    }
    data[key] = value.trim()
  }
  if (data.title?.length > 90 || data.description?.length > 600) {
    throw new TicketError('Use até 90 caracteres no assunto e 600 na descrição.')
  }
  const options = { queue: queues, priority: priorities, agent: agents, stage: stages }
  for (const [key, values] of Object.entries(options)) {
    if (key in data && !values.includes(data[key])) {
      throw new TicketError(fields[key] + ' inválida.')
    }
  }
  return data
}

export function createTicket(id, input, at = new Date().toISOString()) {
  const data = validate({ queue: queues[0], priority: 'Média', agent: agents[0], ...input })
  if (!data.title || !data.description) throw new TicketError('Informe o assunto e a descrição.')
  if (data.stage) throw new TicketError('Todo chamado começa na etapa Novo.')
  return {
    id, ...data, stage: stages[0],
    history: [{ at, message: 'Chamado criado em ' + data.queue + ' · ' + data.agent }],
  }
}

export function updateTicket(ticket, changes, version, at = new Date().toISOString()) {
  if (version !== ticket.history.length) {
    throw new TicketError('O chamado mudou. Revise a nova versão antes de salvar.', 409)
  }
  const data = validate(changes)
  const notes = []
  for (const [key, value] of Object.entries(data)) {
    if (ticket[key] === value) continue
    notes.push(fields[key] + ': ' + ticket[key] + ' → ' + value)
  }
  if (!notes.length) return ticket
  return {
    ...ticket, ...data,
    history: [{ at, message: notes.join(' · ') }, ...ticket.history],
  }
}

export function examples() {
  const rows = [
    ['Acesso bloqueado ao painel', 'A conta foi bloqueada após tentativas de entrada.', 0, 0, 0, 0],
    ['Erro ao exportar relatório', 'A exportação em CSV termina sem gerar o arquivo.', 1, 1, 0, 0],
    ['Rede instável na sala 3', 'A conexão cai durante as reuniões.', 2, 0, 2, 1],
    ['Cadastro de novo usuário', 'Criar acesso para a equipe de vendas.', 0, 2, 1, 1],
    ['Filtro de busca não funciona', 'Aguardando um exemplo de busca para reproduzir o erro.', 1, 1, 3, 2],
    ['Impressora sem conexão', 'O equipamento voltou a responder depois da configuração da rede.', 2, 2, 2, 3],
  ]
  return rows.map(([title, description, q, p, a, s], index) => {
    const at = new Date(Date.now() - (index + 1) * 3600000).toISOString()
    const initial = createTicket(106 - index, {
      title, description, queue: queues[q], priority: priorities[p], agent: agents[a],
    }, at)
    return updateTicket(initial, { stage: stages[s] }, 1, at)
  })
}
