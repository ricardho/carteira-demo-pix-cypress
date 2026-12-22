import { montarConta, nascimentoDeMenor } from '../../support/dados'
import { modalCadastro } from '../../support/componentes/modal-cadastro'
import { stubs } from '../../support/mocks'

describe('UI · cadastro', () => {
  beforeEach(() => {
    // Espião: a requisição segue para o servidor, mas o teste passa a poder observá-la.
    cy.intercept('POST', '/api/contas/cadastro').as('cadastro')
    cy.abrirApp()
    modalCadastro.abrir()
  })

  it('cadastra com dados válidos e confirma o contrato da requisição', () => {
    const conta = montarConta()
    modalCadastro.preencher(conta)
    modalCadastro.enviar()

    cy.wait('@cadastro').then(({ request, response }) => {
      expect(request.body.cpf, 'CPF enviado só com dígitos').to.match(/^\d{11}$/)
      expect(request.body).to.include({ email: conta.email, aceiteTermos: true })
      expect(response.statusCode).to.eq(201)
    })
    modalCadastro.sucesso().should('be.visible')
  })

  it('campos obrigatórios vazios mostram um erro por campo', () => {
    modalCadastro.enviar()

    cy.wait('@cadastro').its('response.statusCode').should('eq', 422)
    ;['nome', 'email', 'cpf', 'nascimento', 'telefone', 'senha', 'aceiteTermos'].forEach((campo) => {
      modalCadastro.erroDoCampo(campo).should('not.be.empty')
    })
  })

  it('menor de idade é barrado no campo de nascimento', () => {
    modalCadastro.preencher(montarConta({ nascimento: nascimentoDeMenor(16) }))
    modalCadastro.enviar()

    cy.wait('@cadastro')
    modalCadastro.erroDoCampo('nascimento').should('contain.text', '18 anos')
    modalCadastro.sucesso().should('not.be.visible')
  })

  it('CPF já cadastrado (conta criada pela API) mostra o erro geral', () => {
    cy.criarContaApi().then((existente) => {
      modalCadastro.preencher(montarConta({ cpf: existente.cpf }))
      modalCadastro.enviar()

      cy.wait('@cadastro').its('response.statusCode').should('eq', 409)
      modalCadastro.erroGeral().should('have.text', 'CPF já cadastrado.')
    })
  })

  it('com o serviço indisponível (stub 503), a tela informa e não conclui o cadastro', () => {
    // Registrado depois do espião, o stub tem precedência e responde sem chegar ao servidor.
    stubs.cadastroIndisponivel()
    modalCadastro.preencher(montarConta())
    modalCadastro.enviar()

    cy.wait('@cadastroFalha')
    modalCadastro.erroGeral().should('have.text', 'Serviço indisponível. Tente novamente.')
    modalCadastro.sucesso().should('not.be.visible')
  })
})
