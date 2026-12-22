// Teste de fumaça do alvo fictício, sem Cypress: confirma que o servidor demo responde como as
// specs de API esperam. Uso: npm run demo (em outro terminal) e depois npm run demo:smoke.
const crypto = require('node:crypto')

const BASE = process.env.BASE_URL || 'http://localhost:4000'
const SEGREDO = process.env.DEMO_WEBHOOK_SEGREDO || 'segredo-demo-nao-usar'

let falhas = 0
let total = 0
function conferir(nome, condicao, detalhe = '') {
  total += 1
  if (!condicao) falhas += 1
  console.log(`${condicao ? 'ok  ' : 'FALHA'}  ${nome}${condicao ? '' : `  -> ${detalhe}`}`)
}

async function chamar(metodo, caminho, { corpo, token, cabecalhos = {}, bruto } = {}) {
  const h = { 'content-type': 'application/json', ...cabecalhos }
  if (token) h.authorization = `Bearer ${token}`
  const r = await fetch(BASE + caminho, {
    method: metodo,
    headers: h,
    body: bruto ?? (corpo ? JSON.stringify(corpo) : undefined),
  })
  const texto = await r.text()
  let dados = null
  try { dados = texto ? JSON.parse(texto) : null } catch { /* sem corpo JSON */ }
  return { status: r.status, dados }
}

function gerarCpf() {
  const base = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10))
  if (base.every((d) => d === base[0])) return gerarCpf()
  const dv = (ds) => {
    const soma = ds.reduce((a, d, i) => a + d * (ds.length + 1 - i), 0)
    const r = (soma * 10) % 11
    return r === 10 ? 0 : r
  }
  const d1 = dv(base)
  const d2 = dv([...base, d1])
  return [...base, d1, d2].join('')
}

const unico = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const novaConta = (o = {}) => ({
  nome: 'Cliente Teste', email: `c.${unico()}@example.com`, cpf: gerarCpf(), nascimento: '1990-05-20',
  telefone: '11999998888', senha: 'Senha@12345', aceiteTermos: true, ...o,
})

async function criarEAutenticar() {
  const conta = novaConta()
  const c = await chamar('POST', '/api/contas/cadastro', { corpo: conta })
  const l = await chamar('POST', '/api/auth/login', { corpo: { email: conta.email, senha: conta.senha } })
  return { conta, id: c.dados.id, token: l.dados.token }
}

function assinar(corpoBruto) {
  return crypto.createHmac('sha256', SEGREDO).update(corpoBruto).digest('hex')
}

;(async () => {
  console.log(`Alvo: ${BASE}\n`)

  // ---- cadastro ----
  const a = novaConta()
  let r = await chamar('POST', '/api/contas/cadastro', { corpo: a })
  conferir('cadastro válido -> 201 com id', r.status === 201 && typeof r.dados.id === 'string', JSON.stringify(r))
  conferir('cadastro não devolve senha', !JSON.stringify(r.dados).includes('senha'))

  r = await chamar('POST', '/api/contas/cadastro', { corpo: novaConta({ cpf: '11111111111' }) })
  conferir('CPF inválido -> 422 erros.cpf', r.status === 422 && r.dados.erros.cpf, JSON.stringify(r))

  const menor = new Date(Date.now() - 16 * 365.25 * 864e5).toISOString().slice(0, 10)
  r = await chamar('POST', '/api/contas/cadastro', { corpo: novaConta({ nascimento: menor }) })
  conferir('menor de idade -> 422 erros.nascimento', r.status === 422 && /18 anos/.test(r.dados.erros.nascimento), JSON.stringify(r))

  r = await chamar('POST', '/api/contas/cadastro', { corpo: novaConta({ cpf: a.cpf }) })
  conferir('CPF duplicado -> 409 campo cpf', r.status === 409 && r.dados.campo === 'cpf', JSON.stringify(r))

  r = await chamar('POST', '/api/contas/cadastro', { corpo: novaConta({ email: a.email }) })
  conferir('e-mail duplicado -> 409 campo email', r.status === 409 && r.dados.campo === 'email', JSON.stringify(r))

  for (const campo of ['nome', 'email', 'cpf', 'nascimento', 'telefone', 'senha']) {
    r = await chamar('POST', '/api/contas/cadastro', { corpo: novaConta({ [campo]: '' }) })
    conferir(`campo "${campo}" vazio -> 422 erros.${campo}`, r.status === 422 && r.dados.erros[campo], JSON.stringify(r))
  }
  r = await chamar('POST', '/api/contas/cadastro', { corpo: novaConta({ aceiteTermos: false }) })
  conferir('sem aceite dos termos -> 422 erros.aceiteTermos', r.status === 422 && r.dados.erros.aceiteTermos, JSON.stringify(r))

  // ---- autenticação ----
  r = await chamar('POST', '/api/auth/login', { corpo: { email: a.email, senha: a.senha } })
  conferir('login válido -> 200 com token e usuário', r.status === 200 && r.dados.token && r.dados.usuario.email === a.email, JSON.stringify(r))
  const tokenA = r.dados.token

  const errada = await chamar('POST', '/api/auth/login', { corpo: { email: a.email, senha: 'errada-errada' } })
  const inexistente = await chamar('POST', '/api/auth/login', { corpo: { email: `x.${unico()}@example.com`, senha: 'qualquer-coisa' } })
  conferir('senha errada -> 401', errada.status === 401)
  conferir('e-mail inexistente -> 401 com a mesma mensagem (sem enumerar usuários)', inexistente.status === 401 && inexistente.dados.erro === errada.dados.erro)

  r = await chamar('GET', '/api/auth/sessao')
  conferir('sessão sem token -> 401', r.status === 401)
  r = await chamar('GET', '/api/auth/sessao', { token: 'adulterado' })
  conferir('sessão com token adulterado -> 401', r.status === 401)
  r = await chamar('GET', '/api/auth/sessao', { token: tokenA })
  conferir('sessão com token -> 200', r.status === 200 && r.dados.email === a.email)
  r = await chamar('POST', '/api/auth/logout', { token: tokenA })
  conferir('logout -> 204', r.status === 204)
  r = await chamar('GET', '/api/auth/sessao', { token: tokenA })
  conferir('token invalidado pelo logout -> 401', r.status === 401)

  // ---- PIX ----
  const u1 = await criarEAutenticar()
  const u2 = await criarEAutenticar()

  r = await chamar('POST', '/api/pix/cobrancas', { token: u1.token, corpo: { valorCentavos: 1999 } })
  conferir('PIX 1999 (abaixo do mínimo) -> 422', r.status === 422, JSON.stringify(r))
  r = await chamar('POST', '/api/pix/cobrancas', { token: u1.token, corpo: { valorCentavos: 2000 } })
  conferir('PIX 2000 (limite mínimo) -> 201 PENDENTE', r.status === 201 && r.dados.status === 'PENDENTE' && /^DEMO-PIX-/.test(r.dados.copiaECola), JSON.stringify(r))
  const cob2000 = r.dados
  r = await chamar('POST', '/api/pix/cobrancas', { token: u1.token, corpo: { valorCentavos: 500000 } })
  conferir('PIX 500000 (limite máximo) -> 201', r.status === 201, JSON.stringify(r))
  r = await chamar('POST', '/api/pix/cobrancas', { token: u1.token, corpo: { valorCentavos: 500001 } })
  conferir('PIX 500001 (acima do máximo) -> 422', r.status === 422, JSON.stringify(r))
  r = await chamar('POST', '/api/pix/cobrancas', { corpo: { valorCentavos: 5000 } })
  conferir('PIX sem token -> 401', r.status === 401)

  r = await chamar('GET', `/api/pix/cobrancas/${cob2000.id}`, { token: u2.token })
  conferir('cobrança de outro usuário -> 404', r.status === 404, JSON.stringify(r))

  const corpoPago = JSON.stringify({ cobrancaId: cob2000.id, status: 'PAGO' })
  r = await chamar('POST', '/api/pix/webhook', { bruto: corpoPago, cabecalhos: { 'x-assinatura': 'deadbeef' } })
  conferir('webhook com assinatura inválida -> 401', r.status === 401)
  r = await chamar('GET', '/api/carteira/saldo', { token: u1.token })
  conferir('saldo inalterado após webhook inválido', r.dados.saldoCentavos === 0, JSON.stringify(r))

  r = await chamar('POST', '/api/pix/webhook', { bruto: corpoPago, cabecalhos: { 'x-assinatura': assinar(corpoPago) } })
  conferir('webhook válido -> 200 jaProcessado=false', r.status === 200 && r.dados.jaProcessado === false, JSON.stringify(r))
  r = await chamar('POST', '/api/pix/webhook', { bruto: corpoPago, cabecalhos: { 'x-assinatura': assinar(corpoPago) } })
  conferir('webhook repetido -> 200 jaProcessado=true', r.status === 200 && r.dados.jaProcessado === true, JSON.stringify(r))
  r = await chamar('GET', '/api/carteira/saldo', { token: u1.token })
  conferir('saldo creditado uma única vez (idempotência)', r.dados.saldoCentavos === 2000, JSON.stringify(r))

  // ---- saque ----
  const s = await criarEAutenticar()
  r = await chamar('POST', '/api/saques', { token: s.token, corpo: { valorCentavos: 5000, contaBancariaId: null } })
  conferir('saque sem conta bancária -> 422', r.status === 422 && /conta bancária/i.test(r.dados.erro), JSON.stringify(r))

  r = await chamar('POST', '/api/contas-bancarias', { token: s.token, corpo: { banco: '', agencia: '12', numero: 'x' } })
  conferir('conta bancária inválida -> 422 com erros por campo', r.status === 422 && r.dados.erros.banco && r.dados.erros.agencia && r.dados.erros.numero, JSON.stringify(r))
  r = await chamar('POST', '/api/contas-bancarias', { token: s.token, corpo: { banco: 'Banco Demo', agencia: '0001', numero: '123456' } })
  conferir('conta bancária válida -> 201', r.status === 201 && r.dados.id, JSON.stringify(r))
  const contaBancariaId = r.dados.id

  r = await chamar('POST', '/api/saques', { token: s.token, corpo: { valorCentavos: 2999, contaBancariaId } })
  conferir('saque 2999 (abaixo do mínimo) -> 422', r.status === 422, JSON.stringify(r))
  r = await chamar('POST', '/api/saques', { token: s.token, corpo: { valorCentavos: 3000, contaBancariaId } })
  conferir('saque 3000 sem saldo -> 422 Saldo insuficiente', r.status === 422 && r.dados.erro === 'Saldo insuficiente.', JSON.stringify(r))

  r = await chamar('POST', '/api/_qa/creditar', { corpo: { email: s.conta.email, valorCentavos: 10000 } })
  conferir('hook de QA credita saldo -> 204', r.status === 204)
  r = await chamar('POST', '/api/saques', { token: s.token, corpo: { valorCentavos: 4000, contaBancariaId } })
  conferir('saque 4000 com saldo 10000 -> 201 e saldo 6000', r.status === 201 && r.dados.saldoCentavos === 6000, JSON.stringify(r))
  r = await chamar('GET', '/api/carteira/saldo', { token: s.token })
  conferir('saldo consultado = 6000', r.dados.saldoCentavos === 6000, JSON.stringify(r))

  console.log(`\n${total - falhas}/${total} verificações passaram`)
  process.exit(falhas ? 1 : 0)
})().catch((e) => {
  console.error('Erro ao executar o smoke:', e.message)
  process.exit(2)
})
