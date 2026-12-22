import { brl } from '../../support/dados'
import { stubs } from '../../support/mocks'

describe('UI · depósito via PIX', () => {
  let conta

  // Uma conta por spec: a sessão é criada uma vez e restaurada pelos testes seguintes (cy.session).
  before(() => {
    cy.criarContaApi().then((c) => {
      conta = c
    })
  })

  beforeEach(() => {
    cy.abrirLogado(conta)
    cy.abrirDeposito()
  })

  it('sem valor informado, o botão permanece desabilitado', () => {
    cy.pegar('dep-enviar').should('be.disabled')
  })

  it('valor abaixo do mínimo mostra a mensagem e mantém o botão desabilitado', () => {
    cy.pegar('dep-valor').type('1,00')
    cy.pegar('dep-erro').should('contain.text', 'Valor mínimo: R$ 20,00')
    cy.pegar('dep-enviar').should('be.disabled')
  })

  it('valor rápido preenche o campo', () => {
    cy.pegar('dep-rapido-100').click()
    cy.pegar('dep-valor').should('have.value', '100,00')
    cy.pegar('dep-enviar').should('be.enabled')
  })

  it('gera a cobrança e o contrato da requisição bate com a tela', () => {
    cy.intercept('POST', '/api/pix/cobrancas').as('cobranca')
    cy.pegar('dep-rapido-50').click()
    cy.pegar('dep-enviar').click()

    cy.wait('@cobranca').then(({ request, response }) => {
      expect(request.body).to.deep.equal({ valorCentavos: 5000 })
      expect(response.statusCode).to.eq(201)
      cy.pegar('dep-codigo').should('have.text', response.body.copiaECola)
    })
    cy.pegar('dep-sucesso').should('contain.text', 'Cobrança PIX gerada')
    cy.pegar('dep-copiaecola').should('be.enabled')
  })

  it('gateway indisponível (stub 503): mostra o erro e permite tentar de novo', () => {
    stubs.cobrancaIndisponivel(503)
    cy.pegar('dep-rapido-50').click()
    cy.pegar('dep-enviar').click()

    cy.wait('@cobrancaFalha')
    cy.pegar('dep-erro-servidor').should('be.visible')
    cy.pegar('dep-enviar').should('be.enabled')
    cy.pegar('dep-sucesso').should('not.be.visible')
  })

  it('resposta lenta: o estado de carregamento aparece e some quando a cobrança chega', () => {
    stubs.cobrancaLenta(1500)
    cy.pegar('dep-rapido-50').click()
    cy.pegar('dep-enviar').click()

    cy.pegar('dep-carregando').should('be.visible')
    cy.wait('@cobrancaLenta')
    cy.pegar('dep-carregando').should('not.be.visible')
    cy.pegar('dep-sucesso').should('be.visible')
  })
})

// Conta nova por teste: o saldo exato importa aqui.
describe('UI · depósito · confirmação pelo provedor (webhook)', () => {
  let conta

  beforeEach(() => {
    cy.criarContaApi().then((c) => {
      conta = c
      return cy.abrirLogado(c)
    })
    cy.intercept('POST', '/api/pix/cobrancas').as('cobranca')
    cy.abrirDeposito()
    cy.pegar('dep-rapido-50').click()
    cy.pegar('dep-enviar').click()
  })

  it('o pagamento confirmado pelo webhook atualiza a tela e o saldo', () => {
    cy.wait('@cobranca')
      .its('response.body.id')
      .then((id) => {
        cy.pagarCobrancaWebhook(id).its('status').should('eq', 200)

        // A tela consulta o status a cada segundo: o timeout cobre algumas rodadas.
        cy.pegar('dep-pago', { timeout: 8000 }).should('be.visible')
        cy.pegar('saldo').should('have.text', brl(5000))
      })
  })

  it('o webhook repetido não duplica o crédito', () => {
    cy.wait('@cobranca')
      .its('response.body.id')
      .then((id) => {
        cy.pagarCobrancaWebhook(id)
        cy.pegar('dep-pago', { timeout: 8000 }).should('be.visible')

        cy.pagarCobrancaWebhook(id).its('body.jaProcessado').should('eq', true)
        cy.autenticarApi(conta).then((token) => {
          cy.saldoApi(token).should('eq', 5000)
        })
      })
  })
})
