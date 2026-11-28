// Teste: dividir várias linhas da fatura de uma vez na importação. Rode com: bash scripts/e2e/rodar-importacao-dividir-varias.sh
/* global process, console, window, document, localStorage */
import { createServer } from 'node:http'
import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join, extname } from 'node:path'
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'))
const DIST = process.env.DIST, PORTA = Number(process.env.PORTA_E2E || 5188)
const falhas = []
const ok = (c, m) => { console.log(`${c ? 'OK ' : 'ERRO'} ${m}`); if (!c) falhas.push(m) }
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }
const srv = createServer((req, res) => { const c = new URL(req.url, 'http://x').pathname; const a = existsSync(join(DIST, c)) && c !== '/' ? join(DIST, c) : join(DIST, 'index.html'); res.writeHead(200, { 'content-type': TIPOS[extname(a)] || 'application/octet-stream' }); res.end(readFileSync(a)) }).listen(PORTA)
const SB = 'http://localhost:54321'
const CART = [{ id: 'c1', nome: 'Nubank', titular: 'Giovanna', fechamento: 3, vencimento: 25, ativo: true, limite: 8000 }]
const CATS = [{ id: 'k1', nome: 'Alimentação', subcategorias: ['Mercado'] }, { id: 'k2', nome: 'Assinaturas', subcategorias: ['Outros'] }]
const PESS = [{ id: 'p1', nome: 'Giovanna', cor: 'purple', apelidos: [] }, { id: 'p2', nome: 'Sabrina', cor: 'blue', apelidos: [] }]
const fx = (id, nome, valor, extra) => ({ id, nome, valor, ativo: true, dia_vencimento: 10, mes_inicio: '2026-01', categoria: 'Assinaturas', subcategoria: 'Outros', pessoa: 'Giovanna', ...extra })
const DB = {
  cartoes: CART, categorias: CATS, pessoas: PESS, rendas: [{ mes: '2026-11', giovanna: 8000, sabrina: 0, extra_sabrina: 0, mesada: 0, outros: 0 }],
  fixos: [], divisoes: [], divisoes_repasses: [],
  fixos_valores: [], fixos_pagamentos: [], compras_pagamentos: [], faturas: [], eventos_financeiros: [], importacoes_fatura: [], orcamentos: [], compras: [],
}
const escritas = []; const rpcs = []
const sessao = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 99999, expires_at: 4102444800, user: { id: 'u1', email: 'gi@teste.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } }
writeFileSync(join(process.env.TMP_E2E || '/tmp', 'fatura-dividir-varias.csv'), ['data,descricao,valor,categoria,parcela_atual,parcela_total,cartao,observacao', '2026-10-05,MERCADO CENTRAL,100,Alimentação,,,Nubank,', '2026-10-07,PADARIA DO ZE,40,Alimentação,,,Nubank,', '2026-10-08,FARMACIA SAO JOAO,60,Alimentação,,,Nubank,'].join('\n'))
const browser = await chromium.launch()
async function abrir(vp) {
  const ctx = await browser.newContext({ viewport: vp, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' })
  await ctx.clock.install({ time: new Date('2026-11-15T15:00:00Z') })
  await ctx.route(`${SB}/**`, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/*' }, body: JSON.stringify(b) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    if (url.pathname.startsWith('/auth/v1')) return json({ user: sessao.user })
    const rpc = url.pathname.match(/\/rest\/v1\/rpc\/(\w+)/)
    if (rpc) {
      const corpo = JSON.parse(req.postData() || '{}'); rpcs.push([rpc[1], corpo])
      if (rpc[1] === 'aplicar_importacao') return json({ importacao_id: corpo.p_importacao, status_importacao: 'concluida', status_conciliacao: corpo.p_dados.status_conciliacao, criadas: corpo.p_dados.compras.length, atualizadas: 0, movidas: 0, ids: corpo.p_dados.compras.map((_, i) => 'nova-' + i) })
      return json({ salvo: true })
    }
    const tabela = url.pathname.replace('/rest/v1/', '')
    if (req.method() === 'GET') return json(DB[tabela] || [])
    if (['fixos_valores', 'fixos', 'divisoes'].includes(tabela) && ['POST', 'PATCH'].includes(req.method())) escritas.push([tabela, req.method(), JSON.parse(req.postData() || 'null'), url.search])
    return json([])
  })
  await ctx.addInitScript((s) => { localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)) }, sessao)
  return ctx
}
const erros = []
const cel = await abrir({ width: 390, height: 844 })
const p = await cel.newPage()
p.on('pageerror', (e) => erros.push(e.message))
await p.goto(`http://127.0.0.1:${PORTA}/#/importar`)
await p.waitForSelector('.imp-escolher')
await p.locator('input[type=file][accept=".csv"]').setInputFiles(join(process.env.TMP_E2E || '/tmp', 'fatura-dividir-varias.csv'))
await p.waitForSelector('.imp-config')
await p.getByRole('button', { name: /Analisar lançamentos/ }).click()
await p.waitForSelector('.imp-resumos')
await p.locator('.imp-resumo', { hasText: 'Novas' }).click()
await p.waitForSelector('.imp-linha.nova')
ok((await p.locator('.imp-sel-check').count()) === 0, 'sem entrar no modo de seleção não há caixas de seleção')
await p.getByRole('button', { name: 'Selecionar várias para dividir' }).click()
ok((await p.locator('.imp-sel-check input').count()) === 3, 'o modo de seleção mostra uma caixa em cada linha nova (3)')
ok((await p.locator('.imp-lote-dividir').count()) === 0, 'o painel só aparece depois de selecionar')
await p.getByLabel(/Selecionar Mercado Central/i).check()
await p.getByLabel(/Selecionar Farmacia Sao Joao/i).check()
ok(/2 selecionadas/.test(await p.locator('.imp-lote-barra').innerText()), 'contador mostra 2 selecionadas')
const painel = p.locator('.imp-lote-dividir')
await painel.waitFor()
await painel.getByRole('button', { name: 'Sabrina', exact: true }).click()
await painel.getByRole('button', { name: 'Metade (50%)' }).click()
const prev = (await painel.innerText()).replace(/\s+/g, ' ')
ok(/Sabrina paga R\$\s?80,00 no total de R\$\s?160,00/.test(prev), `prévia: R$ 80,00 de R$ 160,00 (${prev.slice(prev.indexOf('Sabrina paga'), prev.indexOf('Sabrina paga') + 60)})`)
// valor em reais maior que uma das compras: avisa e ignora as que não cabem
await painel.getByLabel('Como informar').selectOption('total')
await painel.getByLabel('Valor da divisão').fill('')
await painel.getByLabel('Valor da divisão').pressSequentially('70')
ok(/1 linha não pode/.test(await painel.innerText()) && /Aplicar a 1 linha/.test(await painel.innerText()), 'R$ 70 não cabe na farmácia (R$ 60): ela é ignorada e só 1 linha recebe')
await painel.getByRole('button', { name: 'Metade (50%)' }).click()
await painel.getByRole('button', { name: /Aplicar a 2 linhas/ }).click()
ok(/Divisão aplicada a 2 linhas/.test(await p.locator('.alert-green').innerText()), 'aviso "Divisão aplicada a 2 linhas"')
ok((await p.locator('.imp-linha.nova', { hasText: /MERCADO/i }).locator('.imp-selos').first().innerText()).toLowerCase().includes('dividida') && (await p.locator('.imp-linha.nova', { hasText: /FARMACIA/i }).locator('.imp-selos').first().innerText()).toLowerCase().includes('dividida'), 'as duas linhas ganharam o selo "dividida"')
ok(!(await p.locator('.imp-linha.nova', { hasText: /PADARIA/i }).locator('.imp-selos').first().innerText()).toLowerCase().includes('dividida'), 'a padaria (não selecionada) ficou sem divisão')
await p.getByRole('button', { name: /Continuar para confirmar/ }).click()
await p.waitForSelector('.imp-confirmar-grade')
const grav = (await p.locator('.imp-gravar').innerText()).replace(/\s+/g, ' ')
ok(/2 divisões com outras pessoas/.test(grav), `a confirmação lista 2 divisões (${grav.slice(grav.indexOf('2 divis') , grav.indexOf('2 divis') + 60)})`)
await p.getByRole('button', { name: 'Confirmar importação' }).click()
for (let i = 0; i < 40 && escritas.filter(([t, m]) => t === 'divisoes' && m === 'POST').length < 2; i++) await p.waitForTimeout(100)
const ds = escritas.filter(([t, m]) => t === 'divisoes' && m === 'POST').map(([, , c]) => [].concat(c)[0])
const refs = ds.map((x) => x.ref_id).sort().join(',')
ok(ds.length === 2 && refs === 'nova-0,nova-2' && ds.every((x) => x.pessoa === 'Sabrina' && x.modo === 'percentual' && Number(x.valor) === 50), `grava 2 divisões (50% da Sabrina) nas compras certas: ${refs}`)
ok(/2 divisões registradas/.test(await p.locator('.imp-assistente').innerText()), 'o resultado informa 2 divisões registradas')
await cel.close()
ok(erros.length === 0, `sem erros de JavaScript ${erros.slice(0, 2).join(' | ').slice(0, 160)}`)
await browser.close(); srv.close()
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTUDO OK')
process.exit(falhas.length ? 1 : 0)
