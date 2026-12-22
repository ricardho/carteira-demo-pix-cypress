// Só o idioma usado: o pacote completo traz todos e encarece o empacotamento de cada spec.
import { faker } from '@faker-js/faker/locale/en'

// CPF sintético, mas com dígitos verificadores calculados de verdade.
export function gerarCpf() {
  const base = Array.from({ length: 9 }, () => faker.number.int({ min: 0, max: 9 }))
  if (base.every((d) => d === base[0])) return gerarCpf()
  const dv = (digitos) => {
    const soma = digitos.reduce((acc, d, i) => acc + d * (digitos.length + 1 - i), 0)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  const d1 = dv(base)
  const d2 = dv([...base, d1])
  return [...base, d1, d2].join('')
}

// Sufixo único: o servidor guarda tudo em memória, mas testes em paralelo não podem colidir.
const unico = () => `${Date.now().toString(36)}${faker.string.alphanumeric(5).toLowerCase()}`

export function montarConta(overrides = {}) {
  return {
    nome: faker.person.fullName(),
    email: `cliente.${unico()}@example.com`,
    cpf: gerarCpf(),
    nascimento: '1990-05-20',
    telefone: `11${faker.string.numeric(9)}`,
    senha: 'Senha@12345',
    aceiteTermos: true,
    ...overrides,
  }
}

export const nascimentoDeMenor = (anos = 16) =>
  new Date(Date.now() - anos * 365.25 * 864e5).toISOString().slice(0, 10)

// Mesmo formato da aplicação ("R$ 1.234,56", com espaço comum, não o espaço sem quebra do Intl).
export const brl = (centavos) =>
  `R$ ${(centavos / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
