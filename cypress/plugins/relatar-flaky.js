// Retry mascara instabilidade: um teste que só passou na 2ª tentativa é flaky, não "verde".
// Esta função transforma cada caso em um aviso visível no log (e na UI do GitHub Actions,
// pelo formato `::warning`). Não altera o resultado do teste.
function relatarFlaky(spec, results) {
  const testes = results?.tests ?? []
  const flaky = testes.filter(
    (t) => t.state === 'passed' && (t.attempts?.length ?? 0) > 1,
  )

  flaky.forEach((t) => {
    const nome = [].concat(t.title).join(' > ')
    console.log(
      `::warning title=Teste flaky::${spec.relative} :: ${nome} (${t.attempts.length} tentativas)`,
    )
  })

  return flaky.length
}

module.exports = { relatarFlaky }
