import * as api from './acoes/api'
import * as sessao from './acoes/sessao'

// Camada fina de registro: a implementação fica em acoes/ (App Actions).
// Interação com a tela fica em componentes/ (Component Objects), importados pelos specs.
Cypress.Commands.addAll({ ...api, ...sessao })

// ---------------------------------------------------------------------------
// Seletores
// ---------------------------------------------------------------------------
Cypress.Commands.add('pegar', (id, opcoes) => cy.get(`[data-cy="${id}"]`, opcoes))

// Alguns componentes existem em duas instâncias no DOM (variante mobile e desktop), alternadas
// por CSS. Filtrar por visibilidade evita agir sobre a instância escondida no viewport atual.
Cypress.Commands.add('pegarVisivel', (id, opcoes) =>
  cy.get(`[data-cy="${id}"]`, opcoes).filter(':visible'),
)

// ---------------------------------------------------------------------------
// Rede
// ---------------------------------------------------------------------------
// Terceiros (métricas, anúncios, chat) não fazem parte do que se testa e deixam a página lenta
// e instável. O host fictício usa o TLD reservado .example, que nunca resolve.
Cypress.Commands.add('bloquearTerceiros', () => {
  cy.intercept({ hostname: /\.example$/ }, { statusCode: 204, body: '' }).as('terceiros')
})
