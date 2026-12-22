import { montarConta } from '../dados'

// App Actions de dados: montam estado pela API (cy.request), sem tela.
// O contrato é conferido na criação. Funções simples que devolvem a chain do Cypress.
const bearer = (token) => ({ Authorization: `Bearer ${token}` })

export const criarContaApi = (overrides = {}) => {
  const conta = montarConta(overrides)
  return cy.request('POST', '/api/contas/cadastro', conta).then(({ status, body }) => {
    expect(status, 'status do cadastro').to.eq(201)
    return { ...conta, id: body.id }
  })
}

export const autenticarApi = ({ email, senha }) =>
  cy.request('POST', '/api/auth/login', { email, senha }).then(({ status, body }) => {
    expect(status, 'status do login').to.eq(200)
    return body.token
  })

export const cadastrarContaBancariaApi = (token, dados = {}) =>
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
    })

export const saldoApi = (token) =>
  cy.request({ url: '/api/carteira/saldo', headers: bearer(token) }).its('body.saldoCentavos')

// Hook que só existe em ambiente de teste: permite montar um estado (saldo) que, em produção,
// exigiria um fluxo real de pagamento.
export const creditarSaldo = (email, valorCentavos) =>
  cy
    .request('POST', '/api/_qa/creditar', { email, valorCentavos })
    .its('status')
    .should('eq', 204)

// Simula o provedor de pagamento: o corpo é assinado em Node (cy.task) e enviado como o
// provedor enviaria. Devolve a resposta completa para o teste decidir o que verificar.
export const pagarCobrancaWebhook = (cobrancaId, { assinaturaInvalida = false } = {}) => {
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
}
