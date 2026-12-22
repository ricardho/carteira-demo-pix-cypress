import { cabecalho } from '../../support/componentes/cabecalho'
import { modalLogin } from '../../support/componentes/modal-login'
import { stubs } from '../../support/mocks'

describe('UI · login', () => {
  beforeEach(() => {
    cy.intercept('POST', '/api/auth/login').as('login')
    cy.abrirApp()
    modalLogin.abrir()
  })

  it('credenciais inválidas mostram o erro e mantêm o usuário deslogado', () => {
    cy.criarContaApi().then((conta) => {
      modalLogin.entrarCom({ email: conta.email, senha: 'senha-errada-123' })

      cy.wait('@login').its('response.statusCode').should('eq', 401)
      modalLogin.erro().should('have.text', 'Credenciais inválidas.')
      cabecalho.saldo().should('not.exist')
    })
  })

  it('login válido (conta criada pela API) mostra o saldo zerado e a saudação', () => {
    cy.criarContaApi().then((conta) => {
      modalLogin.entrarCom(conta)

      cy.wait('@login').its('response.statusCode').should('eq', 200)
      cabecalho.saldo().should('have.text', 'R$ 0,00')
      cabecalho.saudacao().should('contain.text', conta.nome.split(' ')[0])
    })
  })

  it('com o backend fora do ar (stub 500), a tela informa e continua deslogada', () => {
    stubs.loginIndisponivel()
    modalLogin.entrarCom({ email: 'qualquer@example.com', senha: 'qualquer-senha' })

    cy.wait('@loginFalha')
    modalLogin.erro().should('have.text', 'Serviço indisponível. Tente novamente.')
    cabecalho.botaoSair().should('not.exist')
  })
})

describe('UI · logout', () => {
  it('encerra a sessão e remove o token do navegador', () => {
    cy.criarContaApi().then((conta) => cy.abrirLogado(conta))

    cy.intercept('POST', '/api/auth/logout').as('logout')
    cabecalho.sair()

    cy.wait('@logout').its('response.statusCode').should('eq', 204)
    cabecalho.botaoEntrar().should('be.visible')
    cy.window().its('localStorage').invoke('getItem', 'cd.token').should('be.null')
  })
})
