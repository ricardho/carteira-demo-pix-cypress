import { cabecalho } from './cabecalho'

export const modalLogin = {
  abrir() {
    cabecalho.clicarEntrar()
    return cy.pegar('modal-login').should('be.visible') // pronto para uso
  },

  entrarCom({ email, senha }) {
    cy.pegar('login-email').type(email)
    cy.pegar('login-senha').type(senha, { log: false })
    return cy.pegar('login-enviar').click()
  },

  erro: () => cy.pegar('login-erro'),
}
