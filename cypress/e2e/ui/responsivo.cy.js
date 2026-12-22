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

      cy.get('[data-cy="btn-depositar"]').should('have.length', 2)
      cy.get('[data-cy="btn-depositar"]').filter(':visible').should('have.length', 1)

      cy.abrirDeposito()
      cy.pegar('dep-enviar').should('be.disabled')
    })
  })
})
