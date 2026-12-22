import { montarConta, nascimentoDeMenor } from '../../support/dados'
import { stubs } from '../../support/mocks'

describe('UI · cadastro', () => {
  beforeEach(() => {
    // Espião: a requisição segue para o servidor, mas o teste passa a poder observá-la.
    cy.intercept('POST', '/api/contas/cadastro').as('cadastro')
    cy.abrirApp()
    cy.pegar('btn-cadastrar').click()
    cy.pegar('modal-cadastro').should('be.visible')
  })

  it('cadastra com dados válidos e confirma o contrato da requisição', () => {
    const conta = montarConta()
    cy.preencherCadastro(conta)
    cy.pegar('cad-enviar').click()

    cy.wait('@cadastro').then(({ request, response }) => {
      expect(request.body.cpf, 'CPF enviado só com dígitos').to.match(/^\d{11}$/)
      expect(request.body).to.include({ email: conta.email, aceiteTermos: true })
      expect(response.statusCode).to.eq(201)
    })
    cy.pegar('cad-sucesso').should('be.visible')
  })

  it('campos obrigatórios vazios mostram um erro por campo', () => {
    cy.pegar('cad-enviar').click()

    cy.wait('@cadastro').its('response.statusCode').should('eq', 422)
    ;['nome', 'email', 'cpf', 'nascimento', 'telefone', 'senha', 'aceiteTermos'].forEach((campo) => {
      cy.pegar(`erro-${campo}`).should('not.be.empty')
    })
  })

  it('menor de idade é barrado no campo de nascimento', () => {
    cy.preencherCadastro(montarConta({ nascimento: nascimentoDeMenor(16) }))
    cy.pegar('cad-enviar').click()

    cy.wait('@cadastro')
    cy.pegar('erro-nascimento').should('contain.text', '18 anos')
    cy.pegar('cad-sucesso').should('not.be.visible')
  })

  it('CPF já cadastrado (conta criada pela API) mostra o erro geral', () => {
    cy.criarContaApi().then((existente) => {
      cy.preencherCadastro(montarConta({ cpf: existente.cpf }))
      cy.pegar('cad-enviar').click()

      cy.wait('@cadastro').its('response.statusCode').should('eq', 409)
      cy.pegar('erro-geral').should('have.text', 'CPF já cadastrado.')
    })
  })

  it('com o serviço indisponível (stub 503), a tela informa e não conclui o cadastro', () => {
    // Registrado depois do espião, o stub tem precedência e responde sem chegar ao servidor.
    stubs.cadastroIndisponivel()
    cy.preencherCadastro(montarConta())
    cy.pegar('cad-enviar').click()

    cy.wait('@cadastroFalha')
    cy.pegar('erro-geral').should('have.text', 'Serviço indisponível. Tente novamente.')
    cy.pegar('cad-sucesso').should('not.be.visible')
  })
})
