// Evidência em PDF, um arquivo por teste. O HTML é montado aqui e impresso por um navegador
// Chromium já instalado na máquina (Chrome, Edge ou Chromium), sem dependência nova.
const { execFile } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const SITUACAO = { passed: 'PASSOU', failed: 'FALHOU', pending: 'PULADO', skipped: 'NÃO EXECUTADO' }
const MASCARA = '********'
const CHAVE_SENSIVEL = /senha|token|authorization|assinatura|secret|segredo|password|cookie/i
const EM_PARALELO = 3

const chave = (titulo) => titulo.join(' > ')
const ligado = (v) => ['1', 'true'].includes(String(v).toLowerCase())
const slug = (t) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-|-$/g, '')
const escapar = (t) =>
  String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// Mascara por nome de campo e guarda o valor, para também removê-lo de textos livres (ex.: mensagem de erro).
function mascarar(valor, segredos) {
  if (typeof valor === 'string') {
    try {
      const json = JSON.parse(valor)
      if (json && typeof json === 'object') return mascarar(json, segredos)
    } catch {
      // texto comum
    }
    return valor
  }
  if (Array.isArray(valor)) return valor.map((v) => mascarar(v, segredos))
  if (!valor || typeof valor !== 'object') return valor
  return Object.fromEntries(
    Object.entries(valor).map(([k, v]) => {
      // Campo de erro ({ erros: { senha: 'mensagem' } }) não é segredo, e valor vazio não tem o que esconder.
      if (k === 'erros' || !v) return [k, v]
      if (!CHAVE_SENSIVEL.test(k)) return [k, mascarar(v, segredos)]
      if (typeof v === 'string') segredos.add(v.replace(/^Bearer /, ''))
      return [k, MASCARA]
    }),
  )
}

const semSegredos = (texto, segredos) =>
  [...segredos]
    .filter((s) => s.length >= 6)
    .reduce((t, s) => t.split(s).join(MASCARA), String(texto))
    .replace(/Bearer [\w.-]+/g, `Bearer ${MASCARA}`)

function montarHtml({ spec, teste, evidencia, imagem, navegador, quando, segredos }) {
  const limpo = (t) => escapar(semSegredos(t, segredos))
  const bloco = (titulo, v) =>
    v === undefined || v === null || v === ''
      ? ''
      : `<h4>${titulo}</h4><pre>${limpo(typeof v === 'string' ? v : JSON.stringify(v, null, 2))}</pre>`
  const requisicoes = (evidencia?.requisicoes ?? [])
    .map(
      (r, i) => `<section class="req"><h3>${i + 1}. ${limpo(`${r.metodo} ${r.url}`)}
        <small>${r.status ?? 'sem resposta'}${r.duracaoMs ? ` · ${Math.round(r.duracaoMs)} ms` : ''}${r.preparacao ? ' · preparação do spec' : ''}</small></h3>
        ${bloco('Cabeçalhos', r.cabecalhos)}${bloco('Corpo enviado', r.corpo)}${bloco('Resposta', r.resposta)}</section>`,
    )
    .join('')
  const tentativas = teste.attempts?.length ?? 1

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${limpo(teste.title.at(-1))}</title><style>
    @page { size: A4; margin: 14mm }
    body { font: 11px system-ui, sans-serif; color: #1d2733; margin: 0 }
    h1 { font-size: 17px; margin: 2px 0 10px } h2 { font-size: 13px; margin: 18px 0 6px; border-bottom: 1px solid #b8c2cc }
    h3 { font-size: 11px; margin: 10px 0 4px } h4 { font-size: 10px; margin: 6px 0 2px; color: #51606e } small { font-weight: 400; color: #51606e }
    .selo { float: right; padding: 4px 10px; border-radius: 4px; color: #fff; font-weight: 700; background: #51606e }
    .passed { background: #1f7a5c } .failed { background: #b3261e }
    td { padding: 2px 14px 2px 0 } td:first-child { color: #51606e }
    pre { background: #f4f6f8; padding: 6px 8px; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 9.5px }
    pre.erro { background: #fbeceb } img { max-width: 100%; max-height: 200mm; border: 1px solid #b8c2cc }
    .req, figure { break-inside: avoid } figure { margin: 0 }
  </style></head><body>
    <span class="selo ${teste.state}">${SITUACAO[teste.state] ?? teste.state}</span>
    <div>${limpo(teste.title.slice(0, -1).join(' > '))}</div><h1>${limpo(teste.title.at(-1))}</h1>
    <table><tr><td>Spec</td><td>${limpo(spec.relative)}</td></tr>
      <tr><td>Execução do spec</td><td>${quando.toLocaleString('pt-BR')}</td></tr>
      <tr><td>Duração</td><td>${((teste.duration ?? 0) / 1000).toFixed(2)} s</td></tr>
      <tr><td>Tentativas</td><td>${tentativas}${tentativas > 1 && teste.state === 'passed' ? ' (flaky: só passou após repetir)' : ''}</td></tr>
      <tr><td>Navegador</td><td>${limpo(navegador)}</td></tr></table>
    ${teste.displayError ? `<h2>Erro</h2><pre class="erro">${limpo(teste.displayError)}</pre>` : ''}
    ${imagem ? `<h2>Tela ao final do teste</h2><figure><img src="data:image/png;base64,${imagem}"></figure>` : ''}
    ${requisicoes ? `<h2>Chamadas feitas pelo teste à API (cy.request)</h2>${requisicoes}` : ''}
  </body></html>`
}

function imprimir(executavel, html, pdf, perfil) {
  const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer',
    `--user-data-dir=${perfil}`, `--print-to-pdf=${pdf}`, `file:///${html.replace(/\\/g, '/').replace(/^\//, '')}`]
  return new Promise((resolve) => {
    execFile(executavel, args, { timeout: 60000 }, () => resolve(fs.existsSync(pdf) && fs.statSync(pdf).size > 0))
  })
}

// Registra a task e devolve a função a chamar em `after:spec`.
function configurarEvidencias(on, config) {
  const ativa = ligado(process.env.EVIDENCIAS) || ligado(config.expose?.evidencias)
  config.expose = { ...config.expose, evidencias: ativa }
  if (!ativa) return async () => {}

  const inicio = new Date()
  const doisDigitos = (n) => String(n).padStart(2, '0')
  const carimbo = [inicio.getFullYear(), inicio.getMonth() + 1, inicio.getDate()].map(doisDigitos).join('-') +
    `_${[inicio.getHours(), inicio.getMinutes(), inicio.getSeconds()].map(doisDigitos).join('')}`
  // Uma pasta por execução: resultados de execuções diferentes não se misturam.
  const raiz = path.join(config.projectRoot, 'evidencias', carimbo)
  const chromium = config.browsers.find((b) => b.family === 'chromium' && b.name !== 'electron' && b.path)
  const coletadas = new Map()

  on('task', {
    registrarEvidencia(evidencia) {
      coletadas.set(chave(evidencia.titulo), evidencia) // em caso de retry, vale a última tentativa
      return null
    },
  })

  return async (spec, results) => {
    const testes = results?.tests ?? []
    const evidencias = new Map(coletadas)
    coletadas.clear()
    if (!testes.length) return

    const segredos = new Set()
    evidencias.forEach((e) => {
      e.requisicoes = e.requisicoes.map((r) => mascarar(r, segredos))
    })
    const destino = path.join(raiz, spec.relative.replace(/\\/g, '/').replace(/^cypress\/e2e\//, '').replace(/\.cy\.js$/, ''))
    const temporaria = fs.mkdtempSync(path.join(os.tmpdir(), 'evidencias-'))
    fs.mkdirSync(destino, { recursive: true })

    const fila = testes.map((teste, i) => ({ teste, i }))
    let falhas = 0
    const trabalhar = async (n) => {
      for (let item = fila.shift(); item; item = fila.shift()) {
        const { teste, i } = item
        const evidencia = evidencias.get(chave(teste.title))
        const captura = evidencia?.imagem && (results.screenshots ?? []).filter((s) => s.name === evidencia.imagem).at(-1)
        const imagem = captura && fs.existsSync(captura.path) ? fs.readFileSync(captura.path).toString('base64') : null
        const nome = `${doisDigitos(i + 1)}-${slug(teste.title.at(-1))}-${slug(SITUACAO[teste.state] ?? teste.state)}`
        const html = path.join(temporaria, `${i}.html`)
        fs.writeFileSync(html, montarHtml({
          spec, teste, evidencia, imagem, segredos,
          navegador: `${results.browser?.displayName ?? config.browser?.displayName ?? spec.browser ?? 'Electron'}`,
          quando: new Date(results.stats?.startedAt ?? inicio),
        }))
        const pdf = path.join(destino, `${nome}.pdf`)
        if (!chromium || !(await imprimir(chromium.path, html, pdf, path.join(temporaria, `perfil${n}`)))) {
          falhas += 1
          fs.copyFileSync(html, path.join(destino, `${nome}.html`)) // a evidência não se perde
        }
        if (captura) fs.rmSync(captura.path, { force: true }) // já está dentro do PDF
      }
    }
    await Promise.all(Array.from({ length: EM_PARALELO }, (_, n) => trabalhar(n)))
    fs.rmSync(temporaria, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })

    console.log(`Evidências: ${testes.length - falhas} de ${testes.length} PDFs em ${path.relative(config.projectRoot, destino)}`)
    if (falhas) {
      console.log(`::warning title=Evidência sem PDF::${falhas} em HTML (${chromium ? 'falha ao imprimir' : 'nenhum Chrome, Edge ou Chromium encontrado'})`)
    }
  }
}

module.exports = { configurarEvidencias, mascarar, semSegredos }
