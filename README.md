# Carteira Demo · suíte Cypress (API + UI)

Projeto de estudo e portfólio: uma suíte Cypress completa contra uma **carteira digital fictícia**
(cadastro, login, depósito via PIX com webhook assinado e saque). O alvo roda local, sem
dependências, com dados em memória. Nada aqui representa uma empresa, um produto ou um sistema real.

> **Status de verificação (leia antes de confiar):**
> o alvo (`demo/`) foi exercitado de verdade, com 40 verificações de API (`scripts/smoke-api.js`) e
> 25 verificações de interface em Chrome real. **Os specs Cypress foram escritos e conferidos de
> forma estática (sintaxe e seletores contra o HTML), mas ainda não foram executados.** Rode
> `npm test` uma vez e trate qualquer falha como ajuste esperado de primeira execução.

## Como rodar

```bash
npm install
npm run demo          # terminal 1: alvo em http://localhost:4000
npm test              # terminal 2: toda a suíte (headless)
npm run cy:open       # modo interativo
npm run test:ci       # sobe o alvo, espera /saude e roda (um comando)
```

Variáveis do alvo: `PORT` (4000), `DEMO_JITTER_MS` (latência artificial por requisição),
`DEMO_TOKEN_TTL_MS` (10 min), `DEMO_WEBHOOK_SEGREDO`, `DEMO_QA=0` (desliga os hooks `/api/_qa/*`).

## Pirâmide de testes

| Camada | Specs | O que valida |
|---|---|---|
| API (base) | `cypress/e2e/api/*` | Regras de negócio, valores-limite, contrato, segurança (401/404, idempotência, assinatura) |
| UI (topo, enxuta) | `cypress/e2e/ui/*` | Jornadas, mensagens, estados de carregamento e erro, responsividade |

Regra aplicada: se a regra pode ser provada na API, não se repete na UI. A UI cobre o que só ela mostra.

## As técnicas, onde estão e por quê

| Técnica | Onde | Observação |
|---|---|---|
| `cy.intercept` como espião + `cy.wait('@alias')` | `ui/cadastro`, `ui/login`, `ui/saque` | Sincroniza pela rede, não pelo tempo; também confere o contrato da requisição |
| `cy.intercept` como stub | `support/mocks.js` | Falha de gateway/login/cadastro que o alvo não produz sob demanda |
| `res.setDelay` | `stubs.cobrancaLenta` | Mantém a resposta real e só a atrasa: testa o estado de carregamento |
| `cy.request` (API + UI) | `support/commands.js` | Dados montados pela API; a tela só verifica o resultado |
| `cy.session` | `cy.entrar` / `cy.abrirLogado` | Login por API uma vez por usuário; `validate` refaz a sessão se o token expirou |
| Comandos customizados | `support/commands.js` | Cada um é usado por mais de um spec (nenhum "enfeite") |
| Relógio controlado | `ui/gates.cy.js` | `cy.clock` + `cy.tick`: gates assíncronos sem `wait` e sem teste condicional |
| Webhook assinado | `cy.task('assinarWebhook')` | HMAC-SHA256 calculado em Node; o segredo nunca vai ao navegador |

## Flakiness: política

1. **Sem `cy.wait(<ms>)`** em nenhum spec. Espera-se por rede (`@alias`) ou por asserção.
2. **Retry só no CI** (`runMode: 1`, `openMode: 0`): localmente a falha aparece na hora.
3. **Retry não esconde**: `plugins/relatar-flaky.js` lista, em `after:spec`, todo teste que passou apenas na
   segunda tentativa, como `::warning` no GitHub Actions.
4. **Burn-in** (workflow manual): roda a suíte N vezes com `retries=0`. Uma falha em qualquer rodada
   significa teste instável, a ser corrigido, não "reexecutado".
5. **Latência artificial** (`DEMO_JITTER_MS=150` no CI) expõe esperas implícitas que passam só em máquina rápida.
6. **Isolamento**: contas com e-mail e CPF únicos por teste; `testIsolation: true`.

## Paralelização

`cypress-split` divide os specs entre jobs da matrix do GitHub Actions (`SPLIT`/`SPLIT_INDEX`), sem Cypress Cloud.
Cada fatia gera JSON do mochawesome; o job `relatorio` consolida tudo em um único HTML.
Como não há estado compartilhado entre specs, a divisão é segura.

Limite honesto: a divisão é por arquivo. Sem histórico de tempos ela é aproximadamente balanceada, não ótima.

## Decisões e limites

- **Hooks `/api/_qa/*`** só existem no alvo (desligáveis com `DEMO_QA=0`). Em um sistema real, o equivalente
  seria um ambiente de teste com seed ou endpoint de apoio protegido, nunca em produção.
- **Dinheiro em centavos inteiros**, nunca ponto flutuante.
- **Camadas não cobertas**: apps nativos iOS/Android (Cypress não os testa; para isso Robot + Appium),
  carga (Locust/JMeter), acessibilidade automatizada e testes de contrato formais.
- O host `metricas.carteira-demo.example` usa o TLD reservado `.example` e é sempre bloqueado nos testes.

## Estrutura

```
demo/                  alvo fictício (server.js + public/index.html)
scripts/smoke-api.js   verificação do alvo sem Cypress
cypress/e2e/api|ui     specs
cypress/support        comandos, dados, stubs
cypress/plugins        detector de flaky
.github/workflows      CI (matrix + relatório + burn-in)
```
