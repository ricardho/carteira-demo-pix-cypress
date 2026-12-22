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
    cy.abrirSaque()

    cy.pegar('saq-valor').type('30,00')
    cy.pegar('saq-enviar').click()
    cy.pegar('saq-erro').should('have.text', 'Cadastre uma conta bancária.')
  })

  it('cadastra uma conta bancária pela tela e ela é persistida na API', () => {
    cy.abrirLogado(conta)
    cy.abrirSaque()

    cy.intercept('POST', '/api/contas-bancarias').as('salvarConta')
    cy.pegar('saq-nova-conta-abrir').click()
    cy.pegar('saq-banco').type('Banco Demo')
    cy.pegar('saq-agencia').type('0001')
    cy.pegar('saq-numero').type('123456')
    cy.pegar('saq-salvar-conta').click()

    cy.wait('@salvarConta').its('response.statusCode').should('eq', 201)
    cy.pegar('saq-conta').find('option').should('have.length', 1)

    cy.request({ url: '/api/contas-bancarias', headers: { Authorization: `Bearer ${token}` } })
      .its('body')
      .should('have.length', 1)
  })

  it('valor abaixo do mínimo mostra a regra', () => {
    cy.cadastrarContaBancariaApi(token)
    cy.abrirLogado(conta)
    cy.abrirSaque()

    cy.pegar('saq-valor').type('10,00')
    cy.pegar('saq-enviar').click()
    cy.pegar('saq-erro').should('have.text', 'Valor mínimo para saque: R$ 30,00.')
  })

  it('valor acima do saldo mostra saldo insuficiente', () => {
    cy.cadastrarContaBancariaApi(token)
    cy.abrirLogado(conta)
    cy.abrirSaque()

    cy.pegar('saq-valor').type('500,00')
    cy.pegar('saq-enviar').click()
    cy.pegar('saq-erro').should('have.text', 'Saldo insuficiente.')
  })

  it('saque com saldo: confirma na tela, no header e na API', () => {
    // Estado montado por API (hook de QA + conta bancária): o fluxo real de pagamento
    // já é coberto em deposito.cy.js e pix.cy.js.
    cy.creditarSaldo(conta.email, 10000)
    cy.cadastrarContaBancariaApi(token)
    cy.abrirLogado(conta)
    cy.pegar('saldo').should('have.text', 'R$ 100,00')

    cy.abrirSaque()
    cy.intercept('POST', '/api/saques').as('saque')
    cy.pegar('saq-valor').type('40,00')
    cy.pegar('saq-enviar').click()

    cy.wait('@saque').then(({ request, response }) => {
      expect(request.body.valorCentavos).to.eq(4000)
      expect(response.statusCode).to.eq(201)
    })
    cy.pegar('saq-sucesso').should('be.visible')
    cy.pegar('saldo').should('have.text', 'R$ 60,00')
    cy.saldoApi(token).should('eq', 6000)
  })
})
