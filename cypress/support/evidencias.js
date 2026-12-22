// Coleta de evidências por teste (opcional: EVIDENCIAS=1 ou `npm run test:evidencias`).
// Aqui só se coleta; mascaramento de segredos e geração do PDF ficam em plugins/evidencias.js.
// Desligada, esta camada não registra hook nem altera comando algum.
if (Cypress.expose('evidencias')) {
  let requisicoes = []
  let sequencia = 0

  Cypress.Commands.overwrite('request', (original, ...args) => {
    const [a, b, c] = args
    const pedido =
      a && typeof a === 'object'
        ? { metodo: a.method, url: a.url, cabecalhos: a.headers, corpo: a.body }
        : /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/i.test(a)
          ? { metodo: a, url: b, corpo: c }
          : { url: a, corpo: b }

    // Registrada antes do envio: se a chamada falhar, a evidência mostra que não houve resposta.
    const registro = { metodo: 'GET', ...JSON.parse(JSON.stringify(pedido)) }
    requisicoes.push(registro)
    return original(...args).then((res) => {
      Object.assign(registro, { status: res.status, resposta: res.body, duracaoMs: res.duration })
      return res
    })
  })

  // O que já foi chamado quando este hook roda veio do before() do spec.
  beforeEach(() => {
    requisicoes.forEach((r) => {
      r.preparacao = true
    })
  })

  afterEach(() => {
    const evidencia = { titulo: Cypress.currentTest.titlePath, requisicoes }
    requisicoes = []

    if (/[\\/]ui[\\/]/.test(Cypress.spec.relative)) {
      sequencia += 1
      evidencia.imagem = `evidencia-${sequencia}`
      cy.screenshot(evidencia.imagem, { capture: 'viewport', overwrite: true, log: false })
    }
    cy.task('registrarEvidencia', evidencia, { log: false })
  })
}
