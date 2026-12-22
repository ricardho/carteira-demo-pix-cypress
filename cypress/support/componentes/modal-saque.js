import { cabecalho } from './cabecalho'

export const modalSaque = {
  // Abrir o modal dispara a consulta das contas bancárias: sincroniza com a rede, não com o tempo.
  // A resposta chegar não garante que a lista já foi desenhada: quem precisa de uma conta
  // selecionada deve antes afirmar `contas()` no spec.
  abrir() {
    cy.intercept('GET', '/api/contas-bancarias').as('contasBancarias')
    cabecalho.clicarSacar()
    cy.wait('@contasBancarias')
    return cy.pegar('modal-saque').should('be.visible') // pronto para uso
  },

  solicitar(valor) {
    cy.pegar('saq-valor').type(valor)
    return cy.pegar('saq-enviar').click()
  },

  cadastrarConta({ banco, agencia, numero }) {
    cy.pegar('saq-nova-conta-abrir').click()
    cy.pegar('saq-banco').type(banco)
    cy.pegar('saq-agencia').type(agencia)
    cy.pegar('saq-numero').type(numero)
    return cy.pegar('saq-salvar-conta').click()
  },

  // consultas
  contas: () => cy.pegar('saq-conta').find('option'),
  erro: () => cy.pegar('saq-erro'),
  sucesso: () => cy.pegar('saq-sucesso'),
}
