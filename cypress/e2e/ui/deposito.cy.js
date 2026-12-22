import { cabecalho } from '../../support/componentes/cabecalho'
import { modalDeposito } from '../../support/componentes/modal-deposito'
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
    modalDeposito.abrir()
  })

  it('sem valor informado, o botão permanece desabilitado', () => {
    modalDeposito.botaoEnviar().should('be.disabled')
  })

  it('valor abaixo do mínimo mostra a mensagem e mantém o botão desabilitado', () => {
    modalDeposito.digitarValor('1,00')
    modalDeposito.erroDeValor().should('contain.text', 'Valor mínimo: R$ 20,00')
    modalDeposito.botaoEnviar().should('be.disabled')
  })

  it('valor rápido preenche o campo', () => {
    modalDeposito.escolherValorRapido(100)
    modalDeposito.valor().should('have.value', '100,00')
    modalDeposito.botaoEnviar().should('be.enabled')
  })

  it('gera a cobrança e o contrato da requisição bate com a tela', () => {
    cy.intercept('POST', '/api/pix/cobrancas').as('cobranca')
    modalDeposito.escolherValorRapido(50)
    modalDeposito.enviar()

    cy.wait('@cobranca').then(({ request, response }) => {
      expect(request.body).to.deep.equal({ valorCentavos: 5000 })
      expect(response.statusCode).to.eq(201)
      modalDeposito.codigo().should('have.text', response.body.copiaECola)
    })
    modalDeposito.sucesso().should('contain.text', 'Cobrança PIX gerada')
    modalDeposito.botaoCopiaECola().should('be.enabled')
  })

  it('gateway indisponível (stub 503): mostra o erro e permite tentar de novo', () => {
    stubs.cobrancaIndisponivel(503)
    modalDeposito.escolherValorRapido(50)
    modalDeposito.enviar()

    cy.wait('@cobrancaFalha')
    modalDeposito.erroDoServidor().should('be.visible')
    modalDeposito.botaoEnviar().should('be.enabled')
    modalDeposito.sucesso().should('not.be.visible')
  })

  it('resposta lenta: o estado de carregamento aparece e some quando a cobrança chega', () => {
    stubs.cobrancaLenta(1500)
    modalDeposito.escolherValorRapido(50)
    modalDeposito.enviar()

    modalDeposito.carregando().should('be.visible')
    cy.wait('@cobrancaLenta')
    modalDeposito.carregando().should('not.be.visible')
    modalDeposito.sucesso().should('be.visible')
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
    modalDeposito.abrir()
    modalDeposito.escolherValorRapido(50)
    modalDeposito.enviar()
  })

  it('o pagamento confirmado pelo webhook atualiza a tela e o saldo', () => {
    cy.wait('@cobranca')
      .its('response.body.id')
      .then((id) => {
        cy.pagarCobrancaWebhook(id).its('status').should('eq', 200)

        // A tela consulta o status a cada segundo: o timeout cobre algumas rodadas.
        modalDeposito.pago({ timeout: 8000 }).should('be.visible')
        cabecalho.saldo().should('have.text', brl(5000))
      })
  })

  it('o webhook repetido não duplica o crédito', () => {
    cy.wait('@cobranca')
      .its('response.body.id')
      .then((id) => {
        cy.pagarCobrancaWebhook(id)
        modalDeposito.pago({ timeout: 8000 }).should('be.visible')

        cy.pagarCobrancaWebhook(id).its('body.jaProcessado').should('eq', true)
        cy.autenticarApi(conta).then((token) => {
          cy.saldoApi(token).should('eq', 5000)
        })
      })
  })
})
