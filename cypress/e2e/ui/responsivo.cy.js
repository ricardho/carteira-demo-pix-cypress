import { cabecalho } from '../../support/componentes/cabecalho'
import { modalDeposito } from '../../support/componentes/modal-deposito'

const TELAS = ['iphone-xr', 'samsung-s10', 'macbook-16']

// Os mesmos componentes existem em duas variantes no DOM, alternadas por CSS responsivo.
// O teste garante que, em cada tela, só uma fica visível e que o fluxo funciona com ela.
describe('UI · responsividade', () => {
  let conta

  before(() => {
    cy.criarContaApi().then((c) => {
      conta = c
    })
  })

  TELAS.forEach((tela) => {
    it(`${tela}: uma única instância de "Depositar" visível e o modal abre`, () => {
      cy.viewport(tela)
      cy.abrirLogado(conta)

      cabecalho.botoesDepositar().should('have.length', 2)
      cabecalho.botaoDepositarVisivel().should('have.length', 1)

      modalDeposito.abrir()
      modalDeposito.botaoEnviar().should('be.disabled')
    })
  })
})
