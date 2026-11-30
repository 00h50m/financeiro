// Teste: dividir uma linha da fatura com outra pessoa na importação (Divididos). Rode com: bash scripts/e2e/rodar-importacao-dividir.sh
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
writeFileSync(join(process.env.TMP_E2E || '/tmp', 'fatura-dividir.csv'), ['data,descricao,valor,categoria,parcela_atual,parcela_total,cartao,observacao', '2026-10-05,MERCADO CENTRAL,100,Alimentação,,,Nubank,', '2026-10-07,PADARIA DO ZE,40,Alimentação,,,Nubank,'].join('\n'))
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
await p.locator('input[type=file][accept=".csv"]').setInputFiles(join(process.env.TMP_E2E || '/tmp', 'fatura-dividir.csv'))
await p.waitForSelector('.imp-config')
await p.getByRole('button', { name: /Analisar lançamentos/ }).click()
await p.waitForSelector('.imp-resumos')
await p.locator('.imp-resumo', { hasText: 'Novas' }).click()
const padaria = p.locator('.imp-linha.nova', { hasText: 'PADARIA' })
await padaria.waitFor()
await padaria.locator('.imp-linha-topo').click()
await padaria.getByRole('button', { name: 'dividir', exact: true }).click()
await padaria.getByRole('button', { name: 'Sabrina', exact: true }).click()
await padaria.getByRole('button', { name: /Outro valor/ }).click()
const div = padaria.locator('details.imp-dividir')
ok((await div.count()) === 1, 'o editor completo de divisão abre pelo "Outro valor…"')
ok((await div.getByRole('button', { name: 'Sabrina', exact: true }).count()) === 1 && (await div.getByRole('button', { name: 'Giovanna', exact: true }).count()) === 0, 'oferece as outras pessoas (não o dono da compra)')
ok(/incompleta/i.test(await div.innerText()), 'sem valor: avisa que a divisão está incompleta')
await div.getByRole('button', { name: 'Metade (50%)' }).click()
ok(/Dividida com Sabrina: R\$\s?20,00/.test(await div.locator('summary').innerText()), 'metade de R$ 40,00 = R$ 20,00 no resumo')
ok(/paga R\$\s?20,00/.test(await div.innerText()) && /sua parte fica R\$\s?20,00/.test(await div.innerText()), 'mostra quanto ela paga e a sua parte')
ok(/Sabrina 50%/.test(await padaria.locator('.imp-rapida').innerText()), 'a linha mostra a divisão "Sabrina 50%" (sem abrir o cartão)')
await p.getByRole('button', { name: /Continuar para confirmar/ }).click()
await p.waitForSelector('.imp-confirmar-grade')
const grav = (await p.locator('.imp-gravar').innerText()).replace(/\s+/g, ' ')
ok(/1 divisão com outras pessoas/.test(grav) && /Sabrina/.test(grav) && /20,00/.test(grav), `a confirmação lista a divisão (${grav.slice(0, 160)})`)
ok(escritas.length === 0, 'nada gravado antes de confirmar')
await p.getByRole('button', { name: 'Confirmar importação' }).click()
for (let i = 0; i < 40 && !escritas.some(([t, m]) => t === 'divisoes' && m === 'POST'); i++) await p.waitForTimeout(100)
const imp = rpcs.find(([n]) => n === 'aplicar_importacao')
ok(imp && imp[1].p_dados.compras.length === 2 && imp[1].p_dados.compras[1].descricao.toLowerCase().includes('padaria'), 'a importação criou as 2 compras com o valor cheio (a padaria é a 2ª)')
const e = escritas.find(([t, m]) => t === 'divisoes' && m === 'POST')
const c = [].concat(e?.[2])[0]
ok(c && c.ref_id === 'nova-1' && c.pessoa === 'Sabrina' && c.modo === 'percentual' && Number(c.valor) === 50 && c.tipo === 'compra', `a divisão foi gravada para a compra certa (nova-1 = padaria) (${JSON.stringify(c)?.slice(0, 140)})`)
ok(/1 divisão registrada/.test(await p.locator('.imp-assistente').innerText()), 'o resultado informa a divisão registrada')
await cel.close()
ok(erros.length === 0, `sem erros de JavaScript ${erros.slice(0, 2).join(' | ').slice(0, 160)}`)
await browser.close(); srv.close()
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTUDO OK')
process.exit(falhas.length ? 1 : 0)
