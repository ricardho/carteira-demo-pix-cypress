const { defineConfig } = require('cypress')
const cypressSplit = require('cypress-split')
const crypto = require('node:crypto')
const { configurarEvidencias } = require('./cypress/plugins/evidencias')
const { relatarFlaky } = require('./cypress/plugins/relatar-flaky')

// Mesmo segredo (fictício) do servidor demo. Fica no Node, nunca no bundle do navegador.
const WEBHOOK_SEGREDO = process.env.DEMO_WEBHOOK_SEGREDO || 'segredo-demo-nao-usar'

module.exports = defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4000',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
    viewportWidth: 1280,
    viewportHeight: 800,

    // --- Estabilidade -------------------------------------------------------
    // Retry só no CI (runMode). Localmente (openMode) a falha tem que aparecer.
    // Todo teste que só passa na 2ª tentativa é reportado como flaky em `after:spec`.
    retries: { runMode: 1, openMode: 0 },
    testIsolation: true, // exigido por cy.session; cada teste começa com estado limpo
    defaultCommandTimeout: 6000,
    requestTimeout: 10000,
    responseTimeout: 15000,

    video: false,
    screenshotOnRunFailure: true,

    // --- Relatório ----------------------------------------------------------
    // JSON por spec; o CI consolida tudo em um único HTML (mochawesome-merge + marge).
    reporter: 'mochawesome',
    reporterOptions: {
      reportDir: 'mochawesome-report',
      overwrite: false,
      html: false,
      json: true,
    },

    setupNodeEvents(on, config) {
      // Paralelização sem Cypress Cloud: cada job da matrix recebe uma fatia dos specs
      // (variáveis SPLIT e SPLIT_INDEX). Sem elas, roda tudo.
      cypressSplit(on, config)

      const gerarEvidencias = configurarEvidencias(on, config)

      on('after:spec', async (spec, results) => {
        relatarFlaky(spec, results)
        await gerarEvidencias(spec, results)
      })

      on('task', {
        // O provedor de pagamento assina o corpo do webhook com HMAC-SHA256.
        assinarWebhook(corpoBruto) {
          return crypto.createHmac('sha256', WEBHOOK_SEGREDO).update(corpoBruto).digest('hex')
        },
      })

      return config
    },
  },
})
