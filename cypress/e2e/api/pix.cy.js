describe('API · PIX (cobrança e webhook)', () => {
  let conta
  let token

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

  const criarCobranca = (valorCentavos, tk) =>
    cy.request({
      method: 'POST',
      url: '/api/pix/cobrancas',
      headers: tk === null ? {} : { Authorization: `Bearer ${tk ?? token}` },
      body: { valorCentavos },
      failOnStatusCode: false,
    })

  // Análise de valor-limite: um valor de cada lado de cada fronteira.
  const limites = [
    { valor: 1999, status: 422 },
    { valor: 2000, status: 201 },
    { valor: 500000, status: 201 },
    { valor: 500001, status: 422 },
  ]
  limites.forEach(({ valor, status }) => {
    it(`cobrança de ${valor} centavos responde ${status}`, () => {
      criarCobranca(valor).its('status').should('eq', status)
    })
  })

  it('cobrança sem token: 401', () => {
    criarCobranca(5000, null).its('status').should('eq', 401)
  })

  it('a cobrança nasce PENDENTE e traz o código copia e cola', () => {
    criarCobranca(5000).then(({ body }) => {
      expect(body.status).to.eq('PENDENTE')
      expect(body.copiaECola).to.match(/^DEMO-PIX-/)
    })
  })

  it('cobrança de outro usuário responde 404 (não confirma que o id existe)', () => {
    criarCobranca(5000).then(({ body }) => {
      cy.criarContaApi()
        .then((outra) => cy.autenticarApi(outra))
        .then((tokenOutra) => {
          cy.request({
            url: `/api/pix/cobrancas/${body.id}`,
            headers: { Authorization: `Bearer ${tokenOutra}` },
            failOnStatusCode: false,
          })
            .its('status')
            .should('eq', 404)
        })
    })
  })

  it('webhook com assinatura inválida é recusado e não credita saldo', () => {
    criarCobranca(5000).then(({ body }) => {
      cy.pagarCobrancaWebhook(body.id, { assinaturaInvalida: true }).its('status').should('eq', 401)
      cy.saldoApi(token).should('eq', 0)
    })
  })

  it('webhook assinado credita o saldo uma única vez (idempotência)', () => {
    criarCobranca(5000).then(({ body }) => {
      cy.pagarCobrancaWebhook(body.id).its('body.jaProcessado').should('eq', false)
      // O provedor reenvia o mesmo evento: o segundo não pode creditar de novo.
      cy.pagarCobrancaWebhook(body.id).its('body.jaProcessado').should('eq', true)
      cy.saldoApi(token).should('eq', 5000)
    })
  })

  it('a consulta da cobrança passa de PENDENTE para PAGO', () => {
    criarCobranca(5000).then(({ body }) => {
      const consultar = () =>
        cy.request({ url: `/api/pix/cobrancas/${body.id}`, headers: { Authorization: `Bearer ${token}` } })

      consultar().its('body.status').should('eq', 'PENDENTE')
      cy.pagarCobrancaWebhook(body.id)
      consultar().its('body.status').should('eq', 'PAGO')
    })
  })
})
