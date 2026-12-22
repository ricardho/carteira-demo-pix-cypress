// Os gates renderizam de forma assíncrona (400 ms e 900 ms). Em vez de esperar por tempo real
// ou de tratá-los como "opcionais", o relógio da página é controlado: o teste decide quando
// cada gate deve aparecer e afirma o estado em cada instante, sem nenhuma espera.
describe('UI · gates iniciais (idade e cookies)', () => {
  it('aparecem na ordem esperada e a confirmação é persistida', () => {
    cy.clock()
    cy.abrirApp({ semGates: true })

    cy.tick(500)
    cy.pegar('gate-idade').should('be.visible')
    cy.pegar('gate-cookies').should('not.be.visible')

    cy.pegar('gate-idade-sim').click()
    cy.pegar('gate-idade').should('not.be.visible')

    cy.tick(500)
    cy.pegar('gate-cookies').should('be.visible')
    cy.pegar('gate-cookies-aceitar').click()
    cy.pegar('gate-cookies').should('not.be.visible')

    cy.window().its('localStorage').invoke('getItem', 'cd.idadeOk').should('eq', '1')
    cy.window().its('localStorage').invoke('getItem', 'cd.cookiesOk').should('eq', '1')
  })

  it('depois de confirmados, não voltam a aparecer', () => {
    cy.clock()
    cy.abrirApp() // semeia as confirmações

    cy.tick(2000) // bem além dos dois atrasos
    cy.pegar('gate-idade').should('not.be.visible')
    cy.pegar('gate-cookies').should('not.be.visible')
    cy.pegar('btn-entrar').should('be.visible')
  })
})
