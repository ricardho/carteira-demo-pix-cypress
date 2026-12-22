# Carteira Demo · suíte Cypress (API + UI)

Projeto de estudo e portfólio: uma suíte Cypress completa contra uma **carteira digital fictícia**
(cadastro, login, depósito via PIX com webhook assinado e saque). O alvo roda local, sem
dependências, com dados em memória. Nada aqui representa uma empresa, um produto ou um sistema real.

> **Status de verificação (22/12/2026, Windows 10, Cypress 15.21.2, Electron):**
> 59 testes em 10 specs, todos verdes já na primeira execução, sem alterar specs nem alvo.
> **Burn-in:** 5/5 rodadas verdes com `retries=0` e `DEMO_JITTER_MS=150`, antes e depois da refatoração
> descrita em [Arquitetura](#arquitetura). Os specs foram divididos em 3 processos simultâneos, cada um
> repetindo a sua parte 5 vezes.
> **Corrigido:** uma corrida latente em `ui/saque`. O teste podia solicitar o saque antes de a lista de contas
> bancárias ser desenhada; agora ele afirma que a conta está na lista antes de prosseguir.
> **Ainda não verificado:** o workflow do GitHub Actions e outros navegadores.

## Como rodar

```bash
npm install
npm run demo          # terminal 1: alvo em http://localhost:4000
npm test              # terminal 2: toda a suíte (headless)
npm run cy:open       # modo interativo
npm run test:ci       # sobe o alvo, espera /saude e roda (um comando)
npm run test:evidencias  # suíte com evidência em PDF, um arquivo por teste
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
| `cy.request` (API + UI) | `support/acoes/api.js` | Dados montados pela API; a tela só verifica o resultado |
| `cy.session` | `support/acoes/sessao.js` (`cy.entrar` / `cy.abrirLogado`) | Login por API uma vez por usuário; `validate` refaz a sessão se o token expirou |
| App Actions | `support/acoes/` | Preparam estado por API ou sessão; `commands.js` só as registra |
| Component Objects | `support/componentes/` | Um objeto por componente da tela; concentram os seletores `data-cy` |
| Relógio controlado | `ui/gates.cy.js` | `cy.clock` + `cy.tick`: gates assíncronos sem `wait` e sem teste condicional |
| Webhook assinado | `cy.task('assinarWebhook')` | HMAC-SHA256 calculado em Node; o segredo nunca vai ao navegador |

## Arquitetura

| Camada | Onde | Papel |
|---|---|---|
| Specs | `cypress/e2e/` | Cenário e **asserções**. Nenhum `data-cy` literal nos specs de UI |
| Component Objects | `cypress/support/componentes/` | `cabecalho`, `gates` e os modais de cadastro, login, depósito e saque: seletores, ações e consultas |
| App Actions | `cypress/support/acoes/` | Estado montado por API (`api.js`) e sessão/abertura da aplicação (`sessao.js`) |
| Registro | `cypress/support/commands.js` | Expõe as App Actions como `cy.*` e guarda os comandos de seletor e de rede |

Convenções: os objetos são literais simples, sem classe nem herança; no máximo um usa outro (os modais usam o
cabeçalho para abrir). As funções devolvem a chain do Cypress ou o próprio objeto, nunca um valor síncrono. A única
verificação dentro de um componente é a de "pronto para uso" (modal visível ao abrir).

**O que não foi usado, e por quê**

- **Page Objects clássicos (uma classe por página):** a aplicação é uma página única com modais. Uma classe para ela
  juntaria cadastro, login, depósito e saque sem relação entre si. O componente é a unidade que faz sentido aqui.
- **Objetos para os specs de API:** `cy.request` direto deixa o contrato visível no teste, e há pouca repetição.
- **App Action para gerar cobrança:** a tela só acompanha a cobrança que ela mesma gerou, então o teste do webhook
  na UI precisa passar pela tela.

## Flakiness: política

1. **Sem `cy.wait(<ms>)`** em nenhum spec. Espera-se por rede (`@alias`) ou por asserção.
2. **Retry só no CI** (`runMode: 1`, `openMode: 0`): localmente a falha aparece na hora.
3. **Retry não esconde**: `plugins/relatar-flaky.js` lista, em `after:spec`, todo teste que passou apenas na
   segunda tentativa, como `::warning` no GitHub Actions.
4. **Burn-in** (workflow manual): roda a suíte N vezes com `retries=0`. Uma falha em qualquer rodada
   significa teste instável, a ser corrigido, não "reexecutado".
5. **Latência artificial** (`DEMO_JITTER_MS=150` no CI) expõe esperas implícitas que passam só em máquina rápida.
6. **Isolamento**: contas com e-mail e CPF únicos por teste; `testIsolation: true`.

## Evidências em PDF

Opcional, desligada por padrão. Ative com `npm run test:evidencias` ou com a variável `EVIDENCIAS=1`.
Cada execução cria `evidencias/<data>_<hora>/<api|ui>/<spec>/`, com um PDF por teste:

- **Todos:** resultado, spec, data, duração, tentativas, navegador, mensagem de erro (se houver) e chamadas `cy.request`.
- **UI:** também a tela ao final do teste.

Senhas, tokens e assinaturas são mascarados antes de o arquivo ser gerado; e-mails, nomes e CPFs aparecem, porque são
fictícios. A impressão usa o Chrome, Edge ou Chromium instalado; sem nenhum deles, a evidência fica em HTML e um aviso
aparece no log. Funciona em `cypress run`, não no modo interativo. No CI, marque `evidencias` ao disparar o workflow
manualmente: os PDFs saem como artefato.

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
cypress/support        acoes (App Actions), componentes (Component Objects), registro de comandos, dados, stubs
cypress/plugins        detector de flaky e gerador de evidências em PDF
.github/workflows      CI (matrix + relatório + burn-in)
```
