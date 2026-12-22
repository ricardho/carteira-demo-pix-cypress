// Alvo fictício dos testes: API e front de uma "carteira digital" de demonstração.
// Sem dependências, estado em memória, nenhum dado real. Existe só para a suíte Cypress
// ter contra o que rodar de forma reproduzível, local e no CI.
//
// Variáveis de ambiente:
//   PORT                   porta (padrão 4000)
//   DEMO_JITTER_MS         atraso aleatório (0..N ms) em toda chamada de API, para exercitar a estabilidade
//   DEMO_TOKEN_TTL_MS      validade do token (padrão 10 min)
//   DEMO_WEBHOOK_SEGREDO   segredo da assinatura do webhook (fictício)
//   DEMO_QA=0              desliga os endpoints /api/_qa/* (existem só em ambiente de teste)
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const PORTA = Number(process.env.PORT || 4000)
const JITTER_MS = Number(process.env.DEMO_JITTER_MS || 0)
const TOKEN_TTL_MS = Number(process.env.DEMO_TOKEN_TTL_MS || 10 * 60 * 1000)
const WEBHOOK_SEGREDO = process.env.DEMO_WEBHOOK_SEGREDO || 'segredo-demo-nao-usar'
const QA_HABILITADO = process.env.DEMO_QA !== '0'
const PUBLICO = path.join(__dirname, 'public')

// Valores em centavos (inteiros): dinheiro nunca é float.
const LIMITES = { depositoMin: 2000, depositoMax: 500000, saqueMin: 3000 }

const estado = {
  contas: new Map(), // email -> conta
  cpfs: new Set(),
  tokens: new Map(), // token -> { email, expiraEm }
  cobrancas: new Map(), // id -> cobrança
  bancarias: new Map(), // email -> [conta bancária]
}

// ---------------------------------------------------------------------------
// utilidades
// ---------------------------------------------------------------------------
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const id = (prefixo) => `${prefixo}_${crypto.randomBytes(8).toString('hex')}`
const brl = (centavos) =>
  'R$ ' + (centavos / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')

function responder(res, status, corpo) {
  if (corpo === undefined) {
    res.writeHead(status)
    return res.end()
  }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(corpo))
}

function lerCorpoBruto(req) {
  return new Promise((resolve, reject) => {
    const partes = []
    req.on('data', (p) => partes.push(p))
    req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')))
    req.on('error', reject)
  })
}

function cpfValido(valor) {
  const d = String(valor).replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const dv = (n) => {
    let soma = 0
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}

function idade(nascimento) {
  const n = new Date(`${nascimento}T00:00:00Z`)
  if (Number.isNaN(n.getTime())) return null
  const hoje = new Date()
  let anos = hoje.getUTCFullYear() - n.getUTCFullYear()
  const jaFez =
    hoje.getUTCMonth() > n.getUTCMonth() ||
    (hoje.getUTCMonth() === n.getUTCMonth() && hoje.getUTCDate() >= n.getUTCDate())
  if (!jaFez) anos -= 1
  return anos
}

const hashSenha = (senha, sal) => crypto.scryptSync(senha, sal, 32, { N: 1024 }).toString('hex')

function contaAutenticada(req) {
  const cab = req.headers.authorization || ''
  const token = cab.startsWith('Bearer ') ? cab.slice(7) : null
  if (!token) return { erro: 'Não autenticado.' }
  const sessao = estado.tokens.get(token)
  if (!sessao) return { erro: 'Não autenticado.' }
  if (sessao.expiraEm < Date.now()) {
    estado.tokens.delete(token)
    return { erro: 'Sessão expirada.' }
  }
  return { conta: estado.contas.get(sessao.email), token }
}

// ---------------------------------------------------------------------------
// rotas
// ---------------------------------------------------------------------------
async function rotear(req, res, url) {
  const { pathname } = url
  const metodo = req.method

  if (metodo === 'GET' && pathname === '/saude') return responder(res, 200, { ok: true })

  // ---- QA: só em ambiente de teste ----
  if (pathname.startsWith('/api/_qa/')) {
    if (!QA_HABILITADO) return responder(res, 404, { erro: 'Rota não encontrada.' })
    if (metodo === 'POST' && pathname === '/api/_qa/creditar') {
      const { email, valorCentavos } = JSON.parse((await lerCorpoBruto(req)) || '{}')
      const conta = estado.contas.get(String(email || '').toLowerCase())
      if (!conta || !Number.isInteger(valorCentavos)) return responder(res, 422, { erro: 'Dados inválidos.' })
      conta.saldoCentavos += valorCentavos
      return responder(res, 204)
    }
  }

  // ---- cadastro ----
  if (metodo === 'POST' && pathname === '/api/contas/cadastro') {
    const c = JSON.parse((await lerCorpoBruto(req)) || '{}')
    const erros = {}
    const email = String(c.email || '').trim().toLowerCase()
    const cpf = String(c.cpf || '').replace(/\D/g, '')
    const tel = String(c.telefone || '').replace(/\D/g, '')

    if (!String(c.nome || '').trim()) erros.nome = 'Informe o nome.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erros.email = 'Informe um e-mail válido.'
    if (!cpfValido(cpf)) erros.cpf = 'CPF inválido.'
    if (!c.nascimento) erros.nascimento = 'Informe a data de nascimento.'
    else if (idade(c.nascimento) === null) erros.nascimento = 'Data de nascimento inválida.'
    else if (idade(c.nascimento) < 18) erros.nascimento = 'É necessário ter 18 anos ou mais.'
    if (tel.length < 10 || tel.length > 11) erros.telefone = 'Informe um telefone válido.'
    if (String(c.senha || '').length < 8) erros.senha = 'A senha deve ter ao menos 8 caracteres.'
    if (c.aceiteTermos !== true) erros.aceiteTermos = 'É necessário aceitar os termos.'
    if (Object.keys(erros).length) return responder(res, 422, { erros })

    if (estado.contas.has(email)) return responder(res, 409, { erro: 'E-mail já cadastrado.', campo: 'email' })
    if (estado.cpfs.has(cpf)) return responder(res, 409, { erro: 'CPF já cadastrado.', campo: 'cpf' })

    const sal = crypto.randomBytes(8).toString('hex')
    const conta = {
      id: id('ct'),
      nome: String(c.nome).trim(),
      email,
      cpf,
      sal,
      senhaHash: hashSenha(c.senha, sal),
      saldoCentavos: 0,
    }
    estado.contas.set(email, conta)
    estado.cpfs.add(cpf)
    return responder(res, 201, { id: conta.id })
  }

  // ---- autenticação ----
  if (metodo === 'POST' && pathname === '/api/auth/login') {
    const { email, senha } = JSON.parse((await lerCorpoBruto(req)) || '{}')
    const conta = estado.contas.get(String(email || '').trim().toLowerCase())
    // Mesma resposta para "não existe" e "senha errada": não revela quais e-mails estão cadastrados.
    if (!conta || hashSenha(String(senha || ''), conta.sal) !== conta.senhaHash) {
      return responder(res, 401, { erro: 'Credenciais inválidas.' })
    }
    const token = crypto.randomBytes(24).toString('hex')
    estado.tokens.set(token, { email: conta.email, expiraEm: Date.now() + TOKEN_TTL_MS })
    return responder(res, 200, { token, usuario: { id: conta.id, nome: conta.nome, email: conta.email } })
  }

  if (metodo === 'GET' && pathname === '/api/auth/sessao') {
    const { conta, erro } = contaAutenticada(req)
    if (!conta) return responder(res, 401, { erro })
    return responder(res, 200, { id: conta.id, nome: conta.nome, email: conta.email })
  }

  if (metodo === 'POST' && pathname === '/api/auth/logout') {
    const { conta, erro, token } = contaAutenticada(req)
    if (!conta) return responder(res, 401, { erro })
    estado.tokens.delete(token)
    return responder(res, 204)
  }

  // ---- as rotas abaixo exigem sessão ----
  const protegida = ['/api/carteira/', '/api/pix/cobrancas', '/api/contas-bancarias', '/api/saques']
  const exigeSessao = protegida.some((p) => pathname.startsWith(p))
  let sessao = null
  if (exigeSessao) {
    sessao = contaAutenticada(req)
    if (!sessao.conta) return responder(res, 401, { erro: sessao.erro })
  }

  if (metodo === 'GET' && pathname === '/api/carteira/saldo') {
    return responder(res, 200, { saldoCentavos: sessao.conta.saldoCentavos })
  }

  // ---- PIX (cobrança) ----
  if (metodo === 'POST' && pathname === '/api/pix/cobrancas') {
    const { valorCentavos } = JSON.parse((await lerCorpoBruto(req)) || '{}')
    if (!Number.isInteger(valorCentavos)) return responder(res, 422, { erro: 'Valor inválido.' })
    if (valorCentavos < LIMITES.depositoMin) {
      return responder(res, 422, { erro: `Valor mínimo: ${brl(LIMITES.depositoMin)}.` })
    }
    if (valorCentavos > LIMITES.depositoMax) {
      return responder(res, 422, { erro: `Valor máximo: ${brl(LIMITES.depositoMax)}.` })
    }
    const cobranca = {
      id: id('cb'),
      email: sessao.conta.email,
      valorCentavos,
      status: 'PENDENTE',
    }
    estado.cobrancas.set(cobranca.id, cobranca)
    return responder(res, 201, {
      id: cobranca.id,
      valorCentavos,
      status: cobranca.status,
      copiaECola: `DEMO-PIX-${cobranca.id}`,
    })
  }

  const mCobranca = pathname.match(/^\/api\/pix\/cobrancas\/([\w-]+)$/)
  if (metodo === 'GET' && mCobranca) {
    const cobranca = estado.cobrancas.get(mCobranca[1])
    // 404 (e não 403) para a cobrança de outra pessoa: não confirma que o id existe.
    if (!cobranca || cobranca.email !== sessao.conta.email) return responder(res, 404, { erro: 'Cobrança não encontrada.' })
    return responder(res, 200, { id: cobranca.id, valorCentavos: cobranca.valorCentavos, status: cobranca.status })
  }

  // ---- webhook do provedor (assinado com HMAC-SHA256 sobre o corpo bruto) ----
  if (metodo === 'POST' && pathname === '/api/pix/webhook') {
    const bruto = await lerCorpoBruto(req)
    const recebida = String(req.headers['x-assinatura'] || '')
    const esperada = crypto.createHmac('sha256', WEBHOOK_SEGREDO).update(bruto).digest('hex')
    const iguais =
      recebida.length === esperada.length &&
      crypto.timingSafeEqual(Buffer.from(recebida), Buffer.from(esperada))
    if (!iguais) return responder(res, 401, { erro: 'Assinatura inválida.' })

    const { cobrancaId, status } = JSON.parse(bruto || '{}')
    const cobranca = estado.cobrancas.get(cobrancaId)
    if (!cobranca) return responder(res, 404, { erro: 'Cobrança não encontrada.' })
    if (status !== 'PAGO') return responder(res, 422, { erro: 'Status não suportado.' })
    // Idempotência: o provedor reenvia o mesmo evento; o saldo só pode ser creditado uma vez.
    if (cobranca.status === 'PAGO') return responder(res, 200, { jaProcessado: true })
    cobranca.status = 'PAGO'
    estado.contas.get(cobranca.email).saldoCentavos += cobranca.valorCentavos
    return responder(res, 200, { jaProcessado: false })
  }

  // ---- contas bancárias e saques ----
  if (pathname === '/api/contas-bancarias') {
    const lista = estado.bancarias.get(sessao.conta.email) || []
    if (metodo === 'GET') return responder(res, 200, lista)
    if (metodo === 'POST') {
      const b = JSON.parse((await lerCorpoBruto(req)) || '{}')
      const erros = {}
      if (!String(b.banco || '').trim()) erros.banco = 'Informe o banco.'
      if (!/^\d{3,5}$/.test(String(b.agencia || ''))) erros.agencia = 'Agência inválida.'
      if (!/^\d{4,12}$/.test(String(b.numero || ''))) erros.numero = 'Número da conta inválido.'
      if (Object.keys(erros).length) return responder(res, 422, { erros })
      const nova = { id: id('bk'), banco: b.banco.trim(), agencia: b.agencia, numero: b.numero }
      estado.bancarias.set(sessao.conta.email, [...lista, nova])
      return responder(res, 201, nova)
    }
  }

  if (metodo === 'POST' && pathname === '/api/saques') {
    const { valorCentavos, contaBancariaId } = JSON.parse((await lerCorpoBruto(req)) || '{}')
    const lista = estado.bancarias.get(sessao.conta.email) || []
    if (!lista.some((b) => b.id === contaBancariaId)) {
      return responder(res, 422, { erro: 'Cadastre uma conta bancária.' })
    }
    if (!Number.isInteger(valorCentavos) || valorCentavos < LIMITES.saqueMin) {
      return responder(res, 422, { erro: `Valor mínimo para saque: ${brl(LIMITES.saqueMin)}.` })
    }
    if (valorCentavos > sessao.conta.saldoCentavos) return responder(res, 422, { erro: 'Saldo insuficiente.' })
    sessao.conta.saldoCentavos -= valorCentavos
    return responder(res, 201, { id: id('sq'), valorCentavos, saldoCentavos: sessao.conta.saldoCentavos })
  }

  return responder(res, 404, { erro: 'Rota não encontrada.' })
}

// ---------------------------------------------------------------------------
// servidor + estáticos
// ---------------------------------------------------------------------------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' }

const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')

    if (url.pathname.startsWith('/api/')) {
      if (JITTER_MS) await dormir(Math.random() * JITTER_MS)
      return await rotear(req, res, url)
    }
    if (url.pathname === '/saude') return await rotear(req, res, url)

    const relativo = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    const arquivo = path.join(PUBLICO, relativo)
    if (!arquivo.startsWith(PUBLICO + path.sep) || !fs.existsSync(arquivo)) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
      return res.end('Não encontrado')
    }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' })
    fs.createReadStream(arquivo).pipe(res)
  } catch (e) {
    if (e instanceof SyntaxError) return responder(res, 400, { erro: 'JSON inválido.' })
    console.error(e)
    responder(res, 500, { erro: 'Erro interno.' })
  }
})

servidor.listen(PORTA, () => console.log(`Carteira Demo em http://localhost:${PORTA}`))
