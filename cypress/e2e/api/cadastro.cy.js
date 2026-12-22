import { montarConta, nascimentoDeMenor } from '../../support/dados'

// Camada de API: base da pirâmide. Regra de negócio e contrato ficam aqui; a UI só confirma jornadas.
describe('API · cadastro de conta', () => {
  const cadastrar = (conta) =>
    cy.request({ method: 'POST', url: '/api/contas/cadastro', body: conta, failOnStatusCode: false })

  it('cria a conta e não devolve dado sensível', () => {
    cadastrar(montarConta()).then(({ status, body }) => {
      expect(status).to.eq(201)
      expect(body).to.have.property('id').that.is.a('string')
      expect(body).to.not.have.any.keys('senha', 'senhaHash', 'cpf')
    })
  })

  it('rejeita CPF com dígitos verificadores inválidos', () => {
    cadastrar(montarConta({ cpf: '11111111111' })).then(({ status, body }) => {
      expect(status).to.eq(422)
      expect(body.erros).to.have.property('cpf')
    })
  })

  it('rejeita menor de idade', () => {
    cadastrar(montarConta({ nascimento: nascimentoDeMenor(16) })).then(({ status, body }) => {
      expect(status).to.eq(422)
      expect(body.erros.nascimento).to.match(/18 anos/)
    })
  })

  it('rejeita CPF já cadastrado', () => {
    cy.criarContaApi().then((existente) => {
      cadastrar(montarConta({ cpf: existente.cpf })).then(({ status, body }) => {
        expect(status).to.eq(409)
        expect(body.campo).to.eq('cpf')
      })
    })
  })

  it('rejeita e-mail já cadastrado', () => {
    cy.criarContaApi().then((existente) => {
      cadastrar(montarConta({ email: existente.email })).then(({ status, body }) => {
        expect(status).to.eq(409)
        expect(body.campo).to.eq('email')
      })
    })
  })

  // Data-driven: um teste por campo obrigatório, sem duplicar código.
  ;['nome', 'email', 'cpf', 'nascimento', 'telefone', 'senha'].forEach((campo) => {
    it(`exige o campo "${campo}"`, () => {
      cadastrar(montarConta({ [campo]: '' })).then(({ status, body }) => {
        expect(status).to.eq(422)
        expect(body.erros).to.have.property(campo)
      })
    })
  })

  it('exige o aceite dos termos', () => {
    cadastrar(montarConta({ aceiteTermos: false })).then(({ status, body }) => {
      expect(status).to.eq(422)
      expect(body.erros).to.have.property('aceiteTermos')
    })
  })
})
