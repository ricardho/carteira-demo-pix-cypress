import { stubs } from '../../support/mocks'

describe('UI · login', () => {
  beforeEach(() => {
    cy.intercept('POST', '/api/auth/login').as('login')
    cy.abrirApp()
    cy.pegar('btn-entrar').click()
    cy.pegar('modal-login').should('be.visible')
  })

  it('credenciais inválidas mostram o erro e mantêm o usuário deslogado', () => {
    cy.criarContaApi().then((conta) => {
      cy.pegar('login-email').type(conta.email)
      cy.pegar('login-senha').type('senha-errada-123', { log: false })
      cy.pegar('login-enviar').click()

      cy.wait('@login').its('response.statusCode').should('eq', 401)
      cy.pegar('login-erro').should('have.text', 'Credenciais inválidas.')
      cy.pegar('saldo').should('not.exist')
    })
  })

  it('login válido (conta criada pela API) mostra o saldo zerado e a saudação', () => {
    cy.criarContaApi().then((conta) => {
      cy.pegar('login-email').type(conta.email)
      cy.pegar('login-senha').type(conta.senha, { log: false })
      cy.pegar('login-enviar').click()

      cy.wait('@login').its('response.statusCode').should('eq', 200)
      cy.pegar('saldo').should('have.text', 'R$ 0,00')
      cy.pegar('saudacao').should('contain.text', conta.nome.split(' ')[0])
    })
  })

  it('com o backend fora do ar (stub 500), a tela informa e continua deslogada', () => {
    stubs.loginIndisponivel()
    cy.pegar('login-email').type('qualquer@example.com')
    cy.pegar('login-senha').type('qualquer-senha', { log: false })
    cy.pegar('login-enviar').click()

    cy.wait('@loginFalha')
    cy.pegar('login-erro').should('have.text', 'Serviço indisponível. Tente novamente.')
    cy.pegar('btn-sair').should('not.exist')
  })
})

describe('UI · logout', () => {
  it('encerra a sessão e remove o token do navegador', () => {
    cy.criarContaApi().then((conta) => cy.abrirLogado(conta))

    cy.intercept('POST', '/api/auth/logout').as('logout')
    cy.pegar('btn-sair').click()

    cy.wait('@logout').its('response.statusCode').should('eq', 204)
    cy.pegar('btn-entrar').should('be.visible')
    cy.window().its('localStorage').invoke('getItem', 'cd.token').should('be.null')
  })
})
