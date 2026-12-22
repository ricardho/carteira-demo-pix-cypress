# Carteira Demo: Cypress Test Automation

**English** | [Português (Brasil)](README.pt-BR.md)

[![CI](https://github.com/ricardho/carteira-demo-pix-cypress/actions/workflows/ci.yml/badge.svg)](https://github.com/ricardho/carteira-demo-pix-cypress/actions/workflows/ci.yml)
![Cypress](https://img.shields.io/badge/Cypress-15-17202C?logo=cypress)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)

Test automation suite in **Cypress** covering the **REST API** and the **web UI** of a fictional digital
wallet: sign-up, login, **PIX deposit confirmed by a signed webhook** and withdrawal. It focuses on a lean
test pyramid, network-based synchronization and **per-test PDF evidence**.

> The application under test runs locally, has no dependencies and keeps its data in memory. Nothing here
> represents a real company, product or system. Test names, functions and messages are in Portuguese.

> Related projects: [robot-framework-test-automation](https://github.com/ricardho/robot-framework-test-automation)
> and [selenium-java-test-automation](https://github.com/ricardho/selenium-java-test-automation)

## System under test

| Layer | Application |
|---|---|
| API | `demo/server.js`: accounts, login, PIX charges, signed webhook, bank accounts and withdrawals |
| Web UI | `demo/public/index.html`: a single page with modals, consuming the same API |

## Tech stack

| Purpose | Tool |
|---|---|
| Framework | Cypress 15, JavaScript |
| API testing | `cy.request` |
| Network spies and stubs | `cy.intercept` |
| Test data | Faker, with valid check digits for CPF (Brazilian taxpayer ID) |
| Parallelism | `cypress-split` over a GitHub Actions matrix, without Cypress Cloud |
| Reports | Mochawesome, merged into a single HTML in CI |
| Evidence | One PDF per test, printed by the installed Chrome, Edge or Chromium |
| CI | GitHub Actions, with a manual burn-in job |

## Architecture

```mermaid
flowchart LR
    subgraph Specs["cypress/e2e (scenarios + assertions)"]
        API[api]
        UI[ui]
    end
    subgraph Support["cypress/support"]
        ACT[acoes<br/>App Actions]
        COMP[componentes<br/>Component Objects]
        MOCK[mocks.js<br/>network stubs]
        DATA[dados.js<br/>test data]
    end
    subgraph Plugins["cypress/plugins (Node)"]
        FLAKY[relatar-flaky]
        EVID[evidencias<br/>PDF]
    end
    API --> ACT
    UI --> ACT & COMP & MOCK
    ACT --> DATA
    ACT & COMP --> APP[(Carteira Demo<br/>localhost:4000)]
    Plugins -. listen to every spec .-> Specs
```

```
demo/                    fictional application (server.js + public/index.html)
scripts/smoke-api.js     checks the application without Cypress
cypress/
├── e2e/api/             business rules, boundary values, contract, security
├── e2e/ui/              journeys, messages, loading and error states
├── support/
│   ├── acoes/           App Actions: state through API (api.js) and session (sessao.js)
│   ├── componentes/     Component Objects: header, gates and the four modals
│   ├── commands.js      registers the App Actions as cy.* and the selector commands
│   ├── dados.js         test data factories
│   ├── mocks.js         reusable cy.intercept stubs
│   └── evidencias.js    evidence collection (off by default)
└── plugins/             flaky detector and PDF evidence writer
.github/workflows/       CI: matrix, report and burn-in
```

## Design decisions

- **Rules are proved in the API.** What the API can prove is, as a rule, not repeated in the UI, which covers what only it can show.
- **App Actions.** State is built through the API or a cached session (`cy.session`) whenever the test is not about that screen.
- **Component Objects.** Each component keeps its `data-cy` selectors, actions and queries in one place.
  They are plain objects without inheritance, and **assertions live in the specs**. The only exception is
  "ready to use" (modal visible after opening), which is synchronization.
- **No classic Page Objects.** The application is a single page with modals: one class for it would gather
  unrelated flows. The component is the unit that makes sense here.
- **No objects for the API specs.** Plain `cy.request` keeps the contract visible in the test.
- **Controlled clock.** `cy.clock` and `cy.tick` test the asynchronous age and cookie gates without waiting or conditional tests.
- **Signed webhook.** The HMAC-SHA256 signature is computed in Node (`cy.task`), so the secret never reaches the browser.
- **Slow response without a fake one.** `res.setDelay` keeps the real response and only delays it, to test the loading state.
- **Money in integer cents**, never floating point.
- **QA hooks** (`/api/_qa/*`) exist only in the demo application. A real system would use seeded test
  environments or a protected endpoint, never production.

## Test coverage

| Area | Spec | Tests | Scenarios |
|---|---|---|---|
| API | `api/auth.cy.js` | 5 | valid login, same answer for wrong password and unknown e-mail, invalid token, logout |
| API | `api/cadastro.cy.js` | 12 | sign-up, invalid CPF, minors, duplicates, one test per required field |
| API | `api/pix.cy.js` | 10 | boundary values, 401, another user's charge (404), webhook signature and idempotency |
| API | `api/saque.cy.js` | 5 | bank account validation, minimum amount, insufficient balance, debit |
| UI | `ui/cadastro.cy.js` | 5 | sign-up, required fields, minors, duplicated CPF, service unavailable |
| UI | `ui/deposito.cy.js` | 8 | validation, charge, gateway failure, loading state, webhook confirmation |
| UI | `ui/gates.cy.js` | 2 | age and cookie gates: order and persistence |
| UI | `ui/login.cy.js` | 4 | valid and invalid login, backend down, logout |
| UI | `ui/responsivo.cy.js` | 3 | iPhone XR, Samsung S10 and MacBook 16 |
| UI | `ui/saque.cy.js` | 5 | bank account, business rules, successful withdrawal |
| | **Total** | **59** | |

## Running the tests

**Prerequisites:** Node.js 22+.

```bash
npm install
npm run demo          # terminal 1: application at http://localhost:4000
npm test              # terminal 2: whole suite, headless
```

| What | Command |
|---|---|
| Start the application and run everything | `npm run test:ci` |
| API only / UI only | `npm run test:api` / `npm run test:ui` |
| Interactive mode | `npm run cy:open` |
| With PDF evidence | `npm run test:evidencias` |
| Check the application without Cypress | `npm run demo:smoke` |

### Configuration

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `4000` | application port |
| `DEMO_JITTER_MS` | `0` | random latency added to each API call |
| `DEMO_TOKEN_TTL_MS` | `600000` | token lifetime |
| `DEMO_WEBHOOK_SEGREDO` | fictional value | webhook signing secret |
| `DEMO_QA` | enabled | `0` turns the `/api/_qa/*` hooks off |
| `EVIDENCIAS` | disabled | `1` generates one PDF per test |

## Flakiness policy

- **No `cy.wait(<ms>)`.** Tests wait for the network (`@alias`) or for an assertion.
- **Retries do not hide problems.** In `cypress run` a failed test is retried once, and a test that only passes
  on the second attempt is reported as a `::warning`. In interactive mode there are no retries.
- **Artificial latency.** CI runs with `DEMO_JITTER_MS=150` to expose badly written waits.
- **Isolation.** Unique e-mail and CPF for each account, and `testIsolation: true`.
- **Burn-in.** A manual job repeats the suite N times with `retries=0`: a single failure means a flaky test.

**Local result (Dec 22, 2026, Windows 10, Electron):** 5 of 5 rounds green, 59 tests each, with `retries=0`
and 150 ms of jitter. The specs were split across 3 simultaneous processes, each repeating its share 5 times.

## Test evidence

Off by default. Each run creates `evidencias/<date>_<time>/<api|ui>/<spec>/`, with one PDF per test:

| Test | Content |
|---|---|
| All | result, spec, date, duration, attempts, browser, error message and `cy.request` calls |
| UI | + the screen at the end of the test |

Passwords, tokens and signatures are masked. Names, e-mails and CPFs are shown because they are fictional.
Without Chrome, Edge or Chromium, the evidence is kept as HTML and a warning is logged. It works in
`cypress run`, not in interactive mode.

## CI/CD

`.github/workflows/ci.yml`, on push to `main`, pull requests and manual runs:

1. **Tests:** three parallel jobs, each with a share of the specs. The split is by file, so it is only roughly balanced.
2. **Report:** the Mochawesome results of all jobs merged into a single HTML, available as an artifact.
3. **Burn-in** (manual): set `repeticoes` to repeat the suite without retries.
4. **PDF evidence** (manual): select `evidencias` to get the PDFs as artifacts.

## Out of scope

- Native iOS and Android apps, which Cypress does not test
- Load testing
- Automated accessibility checks
- Formal contract tests
