import { cabecalho } from '../../support/componentes/cabecalho'
import { modalSaque } from '../../support/componentes/modal-saque'

describe('UI · saque', () => {
  let conta
  let token

  // Conta nova por teste: saldo e contas bancárias fazem parte do cenário.
  beforeEach(() => {
    cy.criarContaApi()
      .then((c) => {
        conta = c
        return cy.autenticarApi(c)
      })
      .then((t) => {
        token = t
      })
  })

  it('sem conta bancária cadastrada, o saque é recusado com a orientação', () => {
    cy.abrirLogado(conta)
    modalSaque.abrir()

    modalSaque.solicitar('30,00')
    modalSaque.erro().should('have.text', 'Cadastre uma conta bancária.')
  })

  it('cadastra uma conta bancária pela tela e ela é persistida na API', () => {
    cy.abrirLogado(conta)
    modalSaque.abrir()

    cy.intercept('POST', '/api/contas-bancarias').as('salvarConta')
    modalSaque.cadastrarConta({ banco: 'Banco Demo', agencia: '0001', numero: '123456' })

    cy.wait('@salvarConta').its('response.statusCode').should('eq', 201)
    modalSaque.contas().should('have.length', 1)

    cy.request({ url: '/api/contas-bancarias', headers: { Authorization: `Bearer ${token}` } })
      .its('body')
      .should('have.length', 1)
  })

  it('valor abaixo do mínimo mostra a regra', () => {
    cy.cadastrarContaBancariaApi(token)
    cy.abrirLogado(conta)
    modalSaque.abrir()
    modalSaque.contas().should('have.length', 1) // lista desenhada: o saque leva a conta

    modalSaque.solicitar('10,00')
    modalSaque.erro().should('have.text', 'Valor mínimo para saque: R$ 30,00.')
  })

  it('valor acima do saldo mostra saldo insuficiente', () => {
    cy.cadastrarContaBancariaApi(token)
    cy.abrirLogado(conta)
    modalSaque.abrir()
    modalSaque.contas().should('have.length', 1) // lista desenhada: o saque leva a conta

    modalSaque.solicitar('500,00')
    modalSaque.erro().should('have.text', 'Saldo insuficiente.')
  })

  it('saque com saldo: confirma na tela, no header e na API', () => {
    // Estado montado por API (hook de QA + conta bancária): o fluxo real de pagamento
    // já é coberto em deposito.cy.js e pix.cy.js.
    cy.creditarSaldo(conta.email, 10000)
    cy.cadastrarContaBancariaApi(token)
    cy.abrirLogado(conta)
    cabecalho.saldo().should('have.text', 'R$ 100,00')

    modalSaque.abrir()
    modalSaque.contas().should('have.length', 1) // lista desenhada: o saque leva a conta
    cy.intercept('POST', '/api/saques').as('saque')
    modalSaque.solicitar('40,00')

    cy.wait('@saque').then(({ request, response }) => {
      expect(request.body.valorCentavos).to.eq(4000)
      expect(response.statusCode).to.eq(201)
    })
    modalSaque.sucesso().should('be.visible')
    cabecalho.saldo().should('have.text', 'R$ 60,00')
    cy.saldoApi(token).should('eq', 6000)
  })
})
