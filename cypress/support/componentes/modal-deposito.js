import { cabecalho } from './cabecalho'

export const modalDeposito = {
  abrir() {
    cabecalho.clicarDepositar()
    return cy.pegar('modal-deposito').should('be.visible') // pronto para uso
  },

  digitarValor: (texto) => cy.pegar('dep-valor').type(texto),
  escolherValorRapido: (reais) => cy.pegar(`dep-rapido-${reais}`).click(),
  enviar: () => cy.pegar('dep-enviar').click(),

  // consultas
  valor: () => cy.pegar('dep-valor'),
  botaoEnviar: () => cy.pegar('dep-enviar'),
  erroDeValor: () => cy.pegar('dep-erro'),
  erroDoServidor: () => cy.pegar('dep-erro-servidor'),
  carregando: () => cy.pegar('dep-carregando'),
  sucesso: () => cy.pegar('dep-sucesso'),
  codigo: () => cy.pegar('dep-codigo'),
  botaoCopiaECola: () => cy.pegar('dep-copiaecola'),
  pago: (opcoes) => cy.pegar('dep-pago', opcoes),
}
