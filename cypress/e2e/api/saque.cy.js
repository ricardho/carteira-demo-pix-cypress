describe('API · contas bancárias e saque', () => {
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

  const sacar = (valorCentavos, contaBancariaId) =>
    cy.request({
      method: 'POST',
      url: '/api/saques',
      headers: { Authorization: `Bearer ${token}` },
      body: { valorCentavos, contaBancariaId },
      failOnStatusCode: false,
    })

  it('conta bancária inválida devolve um erro por campo', () => {
    cy.request({
      method: 'POST',
      url: '/api/contas-bancarias',
      headers: { Authorization: `Bearer ${token}` },
      body: { banco: '', agencia: '12', numero: 'x' },
      failOnStatusCode: false,
    }).then(({ status, body }) => {
      expect(status).to.eq(422)
      expect(body.erros).to.have.all.keys('banco', 'agencia', 'numero')
    })
  })

  it('sem conta bancária cadastrada, o saque é recusado', () => {
    sacar(5000, null).then(({ status, body }) => {
      expect(status).to.eq(422)
      expect(body.erro).to.match(/conta bancária/i)
    })
  })

  it('valor abaixo do mínimo é recusado antes de olhar o saldo', () => {
    cy.cadastrarContaBancariaApi(token).then((banco) => {
      sacar(2999, banco.id).then(({ status, body }) => {
        expect(status).to.eq(422)
        expect(body.erro).to.match(/mínimo/i)
      })
    })
  })

  it('valor no mínimo, mas sem saldo: saldo insuficiente', () => {
    cy.cadastrarContaBancariaApi(token).then((banco) => {
      sacar(3000, banco.id).then(({ status, body }) => {
        expect(status).to.eq(422)
        expect(body.erro).to.eq('Saldo insuficiente.')
      })
    })
  })

  it('saque com saldo debita o valor e informa o saldo restante', () => {
    cy.creditarSaldo(conta.email, 10000)
    cy.cadastrarContaBancariaApi(token).then((banco) => {
      sacar(4000, banco.id).then(({ status, body }) => {
        expect(status).to.eq(201)
        expect(body.saldoCentavos).to.eq(6000)
      })
    })
    cy.saldoApi(token).should('eq', 6000)
  })
})
