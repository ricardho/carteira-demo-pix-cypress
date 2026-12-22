import './commands'

// Nenhum teste depende de terceiros.
beforeEach(() => {
  cy.bloquearTerceiros()
})
