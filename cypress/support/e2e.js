import './commands'
import './evidencias'

// Nenhum teste depende de terceiros.
beforeEach(() => {
  cy.bloquearTerceiros()
})
