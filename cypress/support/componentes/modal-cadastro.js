import { cabecalho } from './cabecalho'

export const modalCadastro = {
  abrir() {
    cabecalho.clicarCadastrar()
    return cy.pegar('modal-cadastro').should('be.visible') // pronto para uso
  },

  preencher(c) {
    cy.pegar('cad-nome').type(c.nome)
    cy.pegar('cad-email').type(c.email)
    cy.pegar('cad-cpf').type(c.cpf)
    cy.pegar('cad-nascimento').type(c.nascimento)
    cy.pegar('cad-telefone').type(c.telefone)
    cy.pegar('cad-senha').type(c.senha, { log: false })
    if (c.aceiteTermos) cy.pegar('cad-termos').check()
    return this
  },

  enviar: () => cy.pegar('cad-enviar').click(),

  // consultas
  erroDoCampo: (campo) => cy.pegar(`erro-${campo}`),
  erroGeral: () => cy.pegar('erro-geral'),
  sucesso: () => cy.pegar('cad-sucesso'),
}
