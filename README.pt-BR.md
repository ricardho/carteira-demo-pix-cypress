# Carteira Demo: automação de testes com Cypress

[English](README.md) | **Português (Brasil)**

[![CI](https://github.com/ricardho/carteira-demo-pix-cypress/actions/workflows/ci.yml/badge.svg)](https://github.com/ricardho/carteira-demo-pix-cypress/actions/workflows/ci.yml)
![Cypress](https://img.shields.io/badge/Cypress-15-17202C?logo=cypress)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)

Suíte de automação de testes em **Cypress** que cobre a **API REST** e a **interface web** de uma carteira
digital fictícia: cadastro, login, **depósito via PIX confirmado por webhook assinado** e saque. O foco é uma
pirâmide de testes enxuta, sincronização pela rede e **evidência em PDF por teste**.

> A aplicação testada roda localmente, sem dependências, com dados em memória. Nada aqui representa uma
> empresa, um produto ou um sistema real.

> Projetos relacionados: [robot-framework-test-automation](https://github.com/ricardho/robot-framework-test-automation)
> e [selenium-java-test-automation](https://github.com/ricardho/selenium-java-test-automation)

## Sistema testado

| Camada | Aplicação |
|---|---|
| API | `demo/server.js`: contas, login, cobranças PIX, webhook assinado, contas bancárias e saques |
| Interface web | `demo/public/index.html`: página única com modais, que consome a mesma API |

## Stack

| Finalidade | Ferramenta |
|---|---|
| Framework | Cypress 15, JavaScript |
| Testes de API | `cy.request` |
| Espiões e stubs de rede | `cy.intercept` |
| Massa de dados | Faker, com dígitos verificadores de CPF válidos |
| Paralelismo | `cypress-split` em uma matrix do GitHub Actions, sem Cypress Cloud |
| Relatórios | Mochawesome, consolidado em um único HTML no CI |
| Evidências | Um PDF por teste, impresso pelo Chrome, Edge ou Chromium instalado |
| CI | GitHub Actions, com job manual de burn-in |

## Arquitetura

```mermaid
flowchart LR
    subgraph Specs["cypress/e2e (cenários + asserções)"]
        API[api]
        UI[ui]
    end
    subgraph Support["cypress/support"]
        ACT[acoes<br/>App Actions]
        COMP[componentes<br/>Component Objects]
        MOCK[mocks.js<br/>stubs de rede]
        DATA[dados.js<br/>massa de dados]
    end
    subgraph Plugins["cypress/plugins (Node)"]
        FLAKY[relatar-flaky]
        EVID[evidencias<br/>PDF]
    end
    API --> ACT
    UI --> ACT & COMP & MOCK
    ACT --> DATA
    ACT & COMP --> APP[(Carteira Demo<br/>localhost:4000)]
    Plugins -. acompanham cada spec .-> Specs
```

```
demo/                    aplicação fictícia (server.js + public/index.html)
scripts/smoke-api.js     verifica a aplicação sem o Cypress
cypress/
├── e2e/api/             regras de negócio, valores-limite, contrato, segurança
├── e2e/ui/              jornadas, mensagens, estados de carregamento e erro
├── support/
│   ├── acoes/           App Actions: estado por API (api.js) e sessão (sessao.js)
│   ├── componentes/     Component Objects: cabeçalho, gates e os quatro modais
│   ├── commands.js      registra as App Actions como cy.* e os comandos de seletor
│   ├── dados.js         fábricas de massa de dados
│   ├── mocks.js         stubs reutilizáveis de cy.intercept
│   └── evidencias.js    coleta de evidências (desligada por padrão)
└── plugins/             detector de flaky e gerador de evidências em PDF
.github/workflows/       CI: matrix, relatório e burn-in
```

## Decisões de projeto

- **Regra se prova na API.** O que a API consegue provar, em regra, não se repete na UI, que cobre o que só ela mostra.
- **App Actions.** O estado é montado pela API ou por sessão reaproveitada (`cy.session`) sempre que o teste não é sobre aquela tela.
- **Component Objects.** Cada componente guarda seus seletores `data-cy`, ações e consultas em um só lugar.
  São objetos simples, sem herança, e **as asserções ficam nos specs**. A única exceção é a de "pronto para
  uso" (modal visível ao abrir), que é sincronização.
- **Sem Page Objects clássicos.** A aplicação é uma página única com modais: uma classe para ela juntaria
  fluxos sem relação. O componente é a unidade que faz sentido aqui.
- **Sem objetos para os specs de API.** O `cy.request` direto deixa o contrato visível no teste.
- **Relógio controlado.** `cy.clock` e `cy.tick` testam os gates assíncronos de idade e cookies sem espera e sem teste condicional.
- **Webhook assinado.** A assinatura HMAC-SHA256 é calculada em Node (`cy.task`), e o segredo nunca chega ao navegador.
- **Resposta lenta sem resposta falsa.** `res.setDelay` mantém a resposta real e só a atrasa, para testar o estado de carregamento.
- **Dinheiro em centavos inteiros**, nunca ponto flutuante.
- **Hooks de QA** (`/api/_qa/*`) só existem na aplicação demo. Um sistema real usaria ambiente de teste com
  seed ou um endpoint protegido, nunca produção.

## Cobertura de testes

| Área | Spec | Testes | Cenários |
|---|---|---|---|
| API | `api/auth.cy.js` | 5 | login válido, mesma resposta para senha errada e e-mail inexistente, token inválido, logout |
| API | `api/cadastro.cy.js` | 12 | cadastro, CPF inválido, menor de idade, duplicidade, um teste por campo obrigatório |
| API | `api/pix.cy.js` | 10 | valores-limite, 401, cobrança de outro usuário (404), assinatura e idempotência do webhook |
| API | `api/saque.cy.js` | 5 | validação da conta bancária, valor mínimo, saldo insuficiente, débito |
| UI | `ui/cadastro.cy.js` | 5 | cadastro, campos obrigatórios, menor de idade, CPF duplicado, serviço indisponível |
| UI | `ui/deposito.cy.js` | 8 | validação, cobrança, falha do gateway, carregamento, confirmação pelo webhook |
| UI | `ui/gates.cy.js` | 2 | gates de idade e cookies: ordem e persistência |
| UI | `ui/login.cy.js` | 4 | login válido e inválido, backend fora do ar, logout |
| UI | `ui/responsivo.cy.js` | 3 | iPhone XR, Samsung S10 e MacBook 16 |
| UI | `ui/saque.cy.js` | 5 | conta bancária, regras de negócio, saque concluído |
| | **Total** | **59** | |

## Como rodar

**Pré-requisito:** Node.js 22+.

```bash
npm install
npm run demo          # terminal 1: aplicação em http://localhost:4000
npm test              # terminal 2: toda a suíte, headless
```

| O quê | Comando |
|---|---|
| Subir a aplicação e rodar tudo | `npm run test:ci` |
| Só API / só UI | `npm run test:api` / `npm run test:ui` |
| Modo interativo | `npm run cy:open` |
| Com evidência em PDF | `npm run test:evidencias` |
| Verificar a aplicação sem o Cypress | `npm run demo:smoke` |

### Configuração

| Variável | Padrão | Observação |
|---|---|---|
| `PORT` | `4000` | porta da aplicação |
| `DEMO_JITTER_MS` | `0` | latência aleatória em cada chamada de API |
| `DEMO_TOKEN_TTL_MS` | `600000` | validade do token |
| `DEMO_WEBHOOK_SEGREDO` | valor fictício | segredo da assinatura do webhook |
| `DEMO_QA` | ligado | `0` desliga os hooks `/api/_qa/*` |
| `EVIDENCIAS` | desligado | `1` gera um PDF por teste |

## Política contra flakiness

- **Sem `cy.wait(<ms>)`.** Os testes esperam pela rede (`@alias`) ou por uma asserção.
- **Retry não esconde problema.** No `cypress run`, um teste que falha é repetido uma vez, e o que só passa na
  segunda tentativa vira um `::warning`. No modo interativo não há retry.
- **Latência artificial.** O CI roda com `DEMO_JITTER_MS=150` para expor esperas mal escritas.
- **Isolamento.** E-mail e CPF únicos por conta, e `testIsolation: true`.
- **Burn-in.** Um job manual repete a suíte N vezes com `retries=0`: uma única falha significa teste flaky.

**Resultado local (22/12/2026, Windows 10, Electron):** 5 de 5 rodadas verdes, 59 testes em cada, com
`retries=0` e 150 ms de jitter. Os specs foram divididos em 3 processos simultâneos, cada um repetindo a sua parte 5 vezes.

## Evidências de teste

Desligadas por padrão. Cada execução cria `evidencias/<data>_<hora>/<api|ui>/<spec>/`, com um PDF por teste:

| Teste | Conteúdo |
|---|---|
| Todos | resultado, spec, data, duração, tentativas, navegador, mensagem de erro e chamadas `cy.request` |
| UI | + a tela ao final do teste |

Senhas, tokens e assinaturas são mascarados. Nomes, e-mails e CPFs aparecem porque são fictícios. Sem Chrome,
Edge ou Chromium, a evidência fica em HTML e um aviso aparece no log. Funciona em `cypress run`, não no modo
interativo.

## CI/CD

`.github/workflows/ci.yml`, em push para a `main`, pull requests e disparo manual:

1. **Testes:** três jobs em paralelo, cada um com uma parte dos specs. A divisão é por arquivo, então o equilíbrio é aproximado.
2. **Relatório:** resultados do Mochawesome de todos os jobs em um único HTML, disponível como artefato.
3. **Burn-in** (manual): informe `repeticoes` para repetir a suíte sem retry.
4. **Evidência em PDF** (manual): marque `evidencias` para receber os PDFs como artefato.

## Fora do escopo

- Apps nativos iOS e Android, que o Cypress não testa
- Testes de carga
- Verificações automatizadas de acessibilidade
- Testes de contrato formais
