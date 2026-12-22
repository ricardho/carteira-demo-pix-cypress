describe('API · autenticação e sessão', () => {
  let conta

  // A conta é só lida pelos testes: criar uma por spec basta e economiza chamadas.
  before(() => {
    cy.criarContaApi().then((c) => {
      conta = c
    })
  })

  const login = (email, senha) =>
    cy.request({ method: 'POST', url: '/api/auth/login', body: { email, senha }, failOnStatusCode: false })

  const sessao = (token) =>
    cy.request({
      url: '/api/auth/sessao',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      failOnStatusCode: false,
    })

  it('login válido devolve token e usuário, sem a senha', () => {
    login(conta.email, conta.senha).then(({ status, body }) => {
      expect(status).to.eq(200)
      expect(body.token).to.be.a('string').and.not.be.empty
      expect(body.usuario).to.include({ email: conta.email })
      expect(JSON.stringify(body)).to.not.include(conta.senha)
    })
  })

  it('senha errada e e-mail inexistente respondem igual (não revela quem tem conta)', () => {
    login(conta.email, 'senha-errada-123').then((errada) => {
      login(`ninguem.${Date.now()}@example.com`, 'qualquer-coisa').then((inexistente) => {
        expect(errada.status).to.eq(401)
        expect(inexistente.status).to.eq(401)
        expect(inexistente.body.erro).to.eq(errada.body.erro)
      })
    })
  })

  it('sessão sem token ou com token adulterado: 401', () => {
    sessao(null).its('status').should('eq', 401)
    sessao('token-adulterado').its('status').should('eq', 401)
  })

  it('token válido abre a sessão', () => {
    cy.autenticarApi(conta).then((token) => {
      sessao(token).then(({ status, body }) => {
        expect(status).to.eq(200)
        expect(body.email).to.eq(conta.email)
      })
    })
  })

  it('logout invalida o token', () => {
    cy.autenticarApi(conta).then((token) => {
      cy.request({
        method: 'POST',
        url: '/api/auth/logout',
        headers: { Authorization: `Bearer ${token}` },
      })
        .its('status')
        .should('eq', 204)
      sessao(token).its('status').should('eq', 401)
    })
  })
})
