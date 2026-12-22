// Cabeçalho da aplicação (deslogado: entrar/cadastrar; logado: saldo, saudação e ações).
export const cabecalho = {
  // consultas
  saldo: () => cy.pegar('saldo'),
  saudacao: () => cy.pegar('saudacao'),
  botaoEntrar: () => cy.pegar('btn-entrar'),
  botaoSair: () => cy.pegar('btn-sair'),
  // "Depositar" existe em duas instâncias no DOM (mobile e desktop), alternadas por CSS.
  botoesDepositar: () => cy.pegar('btn-depositar'),
  botaoDepositarVisivel: () => cy.pegarVisivel('btn-depositar'),

  // ações
  clicarEntrar: () => cy.pegar('btn-entrar').click(),
  clicarCadastrar: () => cy.pegar('btn-cadastrar').click(),
  clicarDepositar: () => cy.pegarVisivel('btn-depositar').click(),
  clicarSacar: () => cy.pegar('btn-sacar').click(),
  sair: () => cy.pegar('btn-sair').click(),
}
