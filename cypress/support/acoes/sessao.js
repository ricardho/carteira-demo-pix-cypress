import { cabecalho } from '../componentes/cabecalho'

// App Actions de sessão e abertura da aplicação.

// Chaves de armazenamento da aplicação demo.
const CHAVES = { idade: 'cd.idadeOk', cookies: 'cd.cookiesOk', token: 'cd.token' }

// Estado determinístico em vez de teste condicional: os gates de idade e cookies renderizam
// de forma assíncrona, então em vez de "se aparecer, feche" o teste já parte com eles
// confirmados. O comportamento dos gates em si é coberto, de forma explícita, em gates.cy.js.
function semearGates(win) {
  win.localStorage.setItem(CHAVES.idade, '1')
  win.localStorage.setItem(CHAVES.cookies, '1')
}

// O login acontece uma vez por usuário (pela API, que é rápido); os testes seguintes restauram
// localStorage e cookies. O `validate` roda a cada restauração: se o token expirou, a sessão é
// descartada e refeita sozinha. Depois de cy.entrar() a página está em branco: o teste faz o
// seu próprio cy.visit() (ou usa cy.abrirLogado).
export const entrar = (conta) => {
  cy.session(
    ['carteira', conta.email],
    () => {
      cy.request('POST', '/api/auth/login', { email: conta.email, senha: conta.senha }).then(
        ({ body }) => {
          cy.visit('/', {
            onBeforeLoad: (win) => {
              semearGates(win)
              win.localStorage.setItem(CHAVES.token, body.token)
            },
          })
          cabecalho.saldo().should('be.visible')
        },
      )
    },
    {
      validate() {
        cy.visit('/')
        cabecalho.saldo().should('be.visible')
      },
    },
  )
}

export const abrirApp = ({ semGates = false } = {}) => {
  cy.visit('/', {
    onBeforeLoad: (win) => {
      if (!semGates) semearGates(win)
    },
  })
}

export const abrirLogado = (conta) => {
  entrar(conta)
  cy.visit('/')
  cabecalho.saldo().should('be.visible')
}
