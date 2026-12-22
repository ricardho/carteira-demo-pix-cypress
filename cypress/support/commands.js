import { montarConta } from './dados'

// Chaves de armazenamento da aplicação demo.
const CHAVES = { idade: 'cd.idadeOk', cookies: 'cd.cookiesOk', token: 'cd.token' }

// Estado determinístico em vez de teste condicional: os gates de idade e cookies renderizam
// de forma assíncrona, então em vez de "se aparecer, feche" o teste já parte com eles
// confirmados. O comportamento dos gates em si é coberto, de forma explícita, em gates.cy.js.
function semearGates(win) {
  win.localStorage.setItem(CHAVES.idade, '1')
  win.localStorage.setItem(CHAVES.cookies, '1')
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` })

// ---------------------------------------------------------------------------
// Seletores
// ---------------------------------------------------------------------------
Cypress.Commands.add('pegar', (id, opcoes) => cy.get(`[data-cy="${id}"]`, opcoes))

// Alguns componentes existem em duas instâncias no DOM (variante mobile e desktop), alternadas
// por CSS. Filtrar por visibilidade evita agir sobre a instância escondida no viewport atual.
Cypress.Commands.add('pegarVisivel', (id, opcoes) =>
  cy.get(`[data-cy="${id}"]`, opcoes).filter(':visible'),
)

// ---------------------------------------------------------------------------
// Rede
// ---------------------------------------------------------------------------
// Terceiros (métricas, anúncios, chat) não fazem parte do que se testa e deixam a página lenta
// e instável. O host fictício usa o TLD reservado .example, que nunca resolve.
Cypress.Commands.add('bloquearTerceiros', () => {
  cy.intercept({ hostname: /\.example$/ }, { statusCode: 204, body: '' }).as('terceiros')
})

// ---------------------------------------------------------------------------
// Dados pela API (cy.request): rápido, sem UI, e o contrato é conferido na criação.
// ---------------------------------------------------------------------------
Cypress.Commands.add('criarContaApi', (overrides = {}) => {
  const conta = montarConta(overrides)
  return cy.request('POST', '/api/contas/cadastro', conta).then(({ status, body }) => {
    expect(status, 'status do cadastro').to.eq(201)
    return { ...conta, id: body.id }
  })
})

Cypress.Commands.add('autenticarApi', ({ email, senha }) =>
  cy.request('POST', '/api/auth/login', { email, senha }).then(({ status, body }) => {
    expect(status, 'status do login').to.eq(200)
    return body.token
  }),
)

Cypress.Commands.add('cadastrarContaBancariaApi', (token, dados = {}) =>
  cy
    .request({
      method: 'POST',
      url: '/api/contas-bancarias',
      headers: bearer(token),
      body: { banco: 'Banco Demo', agencia: '0001', numero: '123456', ...dados },
    })
    .then(({ status, body }) => {
      expect(status, 'status do cadastro da conta bancária').to.eq(201)
      return body
    }),
)

Cypress.Commands.add('saldoApi', (token) =>
  cy.request({ url: '/api/carteira/saldo', headers: bearer(token) }).its('body.saldoCentavos'),
)

// Hook que só existe em ambiente de teste: permite montar um estado (saldo) que, em produção,
// exigiria um fluxo real de pagamento.
Cypress.Commands.add('creditarSaldo', (email, valorCentavos) =>
  cy
    .request('POST', '/api/_qa/creditar', { email, valorCentavos })
    .its('status')
    .should('eq', 204),
)

// Simula o provedor de pagamento: o corpo é assinado em Node (cy.task) e enviado como o
// provedor enviaria. Devolve a resposta completa para o teste decidir o que verificar.
Cypress.Commands.add('pagarCobrancaWebhook', (cobrancaId, { assinaturaInvalida = false } = {}) => {
  const corpo = JSON.stringify({ cobrancaId, status: 'PAGO' })
  return cy.task('assinarWebhook', corpo).then((assinatura) =>
    cy.request({
      method: 'POST',
      url: '/api/pix/webhook',
      failOnStatusCode: false,
      headers: {
        'content-type': 'application/json',
        'x-assinatura': assinaturaInvalida ? 'assinatura-invalida' : assinatura,
      },
      body: corpo,
    }),
  )
})

// ---------------------------------------------------------------------------
// Sessão reaproveitada (cy.session)
// ---------------------------------------------------------------------------
// O login acontece uma vez por usuário (pela API, que é rápido); os testes seguintes restauram
// localStorage e cookies. O `validate` roda a cada restauração: se o token expirou, a sessão é
// descartada e refeita sozinha. Depois de cy.entrar() a página está em branco: o teste faz o
// seu próprio cy.visit() (ou usa cy.abrirLogado).
Cypress.Commands.add('entrar', (conta) => {
  cy.session(
    ['carteira', conta.email],
    () => {
      cy.request('POST', '/api/auth/login', { email: conta.email, senha: conta.senha }).then(
        ({ body }) => {
          cy.visit('/', {
            onBeforeLoad: (win) => {
              semearGates(win)
              win.localStorage.setItem(CHAVES.token, body.token)
            },
          })
          cy.pegar('saldo').should('be.visible')
        },
      )
    },
    {
      validate() {
        cy.visit('/')
        cy.pegar('saldo').should('be.visible')
      },
    },
  )
})

Cypress.Commands.add('abrirApp', ({ semGates = false } = {}) => {
  cy.visit('/', {
    onBeforeLoad: (win) => {
      if (!semGates) semearGates(win)
    },
  })
})

Cypress.Commands.add('abrirLogado', (conta) => {
  cy.entrar(conta)
  cy.visit('/')
  cy.pegar('saldo').should('be.visible')
})

// ---------------------------------------------------------------------------
// Ações de tela
// ---------------------------------------------------------------------------
Cypress.Commands.add('abrirDeposito', () => {
  cy.pegarVisivel('btn-depositar').click()
  cy.pegar('modal-deposito').should('be.visible')
})

// Abrir o modal dispara a consulta das contas bancárias: sincroniza com a rede, não com o tempo.
Cypress.Commands.add('abrirSaque', () => {
  cy.intercept('GET', '/api/contas-bancarias').as('contasBancarias')
  cy.pegar('btn-sacar').click()
  cy.wait('@contasBancarias')
  cy.pegar('modal-saque').should('be.visible')
})

Cypress.Commands.add('preencherCadastro', (c) => {
  cy.pegar('cad-nome').type(c.nome)
  cy.pegar('cad-email').type(c.email)
  cy.pegar('cad-cpf').type(c.cpf)
  cy.pegar('cad-nascimento').type(c.nascimento)
  cy.pegar('cad-telefone').type(c.telefone)
  cy.pegar('cad-senha').type(c.senha, { log: false })
  if (c.aceiteTermos) cy.pegar('cad-termos').check()
})
