// Gates iniciais: confirmação de idade e aviso de cookies.
export const gates = {
  idade: () => cy.pegar('gate-idade'),
  cookies: () => cy.pegar('gate-cookies'),

  confirmarIdade: () => cy.pegar('gate-idade-sim').click(),
  aceitarCookies: () => cy.pegar('gate-cookies-aceitar').click(),
}
