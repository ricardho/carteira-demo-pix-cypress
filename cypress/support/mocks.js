// Stubs de rede reutilizáveis (cy.intercept). Cada um registra um alias para o teste
// sincronizar com cy.wait('@alias') em vez de esperar por tempo.
export const stubs = {
  // SIMULA uma falha que o servidor local não produz sob demanda.
  cobrancaIndisponivel(status = 503) {
    return cy
      .intercept('POST', '/api/pix/cobrancas', {
        statusCode: status,
        body: { erro: 'Gateway indisponível' },
      })
      .as('cobrancaFalha')
  },

  // ATRASA a resposta real (não a substitui): a requisição chega ao servidor e a resposta
  // volta depois de `ms`, o que permite observar o estado de carregamento da tela.
  cobrancaLenta(ms = 1500) {
    return cy
      .intercept('POST', '/api/pix/cobrancas', (req) => {
        req.on('response', (res) => {
          res.setDelay(ms)
        })
      })
      .as('cobrancaLenta')
  },

  loginIndisponivel() {
    return cy
      .intercept('POST', '/api/auth/login', {
        statusCode: 500,
        body: { erro: 'Falha simulada' },
      })
      .as('loginFalha')
  },

  cadastroIndisponivel() {
    return cy
      .intercept('POST', '/api/contas/cadastro', { statusCode: 503, body: {} })
      .as('cadastroFalha')
  },
}
