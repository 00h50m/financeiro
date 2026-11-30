// Teste: dividir em poucos toques (botão na linha, repetir a última) e o resumo por pessoa. Rode com: bash scripts/e2e/rodar-importacao-dividir-rapido.sh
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
writeFileSync(join(process.env.TMP_E2E || '/tmp', 'fatura-dividir-rapido.csv'), ['data,descricao,valor,categoria,parcela_atual,parcela_total,cartao,observacao', '2026-10-05,MERCADO CENTRAL,100,Alimentação,,,Nubank,', '2026-10-07,PADARIA DO ZE,40,Alimentação,,,Nubank,', '2026-10-08,FARMACIA SAO JOAO,60,Alimentação,,,Nubank,'].join('\n'))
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
await p.locator('input[type=file][accept=".csv"]').setInputFiles(join(process.env.TMP_E2E || '/tmp', 'fatura-dividir-rapido.csv'))
await p.waitForSelector('.imp-config')
await p.getByRole('button', { name: /Analisar lançamentos/ }).click()
await p.waitForSelector('.imp-resumos')
await p.locator('.imp-resumo', { hasText: 'Novas' }).click()
await p.waitForSelector('.imp-linha.nova')
const L = (t) => p.locator('.imp-linha.nova', { hasText: t })
ok((await p.locator('.imp-resumo-divisoes').count()) === 0, 'sem divisões o resumo por pessoa não aparece')
ok((await L(/CENTRAL/i).getByRole('button', { name: 'dividir', exact: true }).count()) === 1 && (await L(/CENTRAL/i).locator('details.imp-editar[open]').count()) === 0, 'cada linha tem "dividir" mesmo fechada (sem abrir o cartão)')
ok((await L(/CENTRAL/i).getByRole('button', { name: /repetir/i }).count()) === 0, 'sem divisão anterior não oferece "Repetir"')
// 1) Mercado: Dividir → Sabrina → Metade (3 toques)
await L(/CENTRAL/i).getByRole('button', { name: 'dividir', exact: true }).click()
ok((await L(/CENTRAL/i).getByRole('button', { name: 'Giovanna', exact: true }).count()) === 0 && (await L(/CENTRAL/i).getByRole('button', { name: 'Sabrina', exact: true }).count()) === 1, 'pergunta "Quem paga?" só com as outras pessoas')
await L(/CENTRAL/i).getByRole('button', { name: 'Sabrina', exact: true }).click()
await L(/CENTRAL/i).getByRole('button', { name: 'Metade', exact: true }).click()
ok(/Sabrina 50%/.test(await L(/CENTRAL/i).locator('.imp-rapida[role="group"]').innerText()) && /50,00/.test(await L(/CENTRAL/i).locator('.imp-rapida[role="group"]').innerText()), 'a linha mostra "Sabrina 50% · R$ 50,00"')
let resumo = (await p.locator('.imp-resumo-divisoes').innerText()).replace(/\s+/g, ' ')
ok(/Sabrina R\$\s?50,00 1 compra/.test(resumo) && /Você fica com R\$\s?150,00 das compras novas \(R\$\s?200,00\)/.test(resumo), `resumo: Sabrina R$ 50 em 1 compra; você fica com R$ 150 de R$ 200 (${resumo.slice(0, 120)})`)
// 2) Padaria: Repetir (1 toque)
const rep = L(/PADARIA/i).getByRole('button', { name: /repetir: Sabrina 50%/i })
ok((await rep.count()) === 1, 'a próxima linha oferece "↻ Repetir: Sabrina 50%"')
await rep.click()
ok(/20,00/.test(await L(/PADARIA/i).locator('.imp-rapida[role="group"]').innerText()), 'um toque aplica na padaria: R$ 20,00')
// 3) Farmácia: Dividir → Sabrina → Tudo
await L(/SAO JOAO/i).getByRole('button', { name: 'dividir', exact: true }).click()
await L(/SAO JOAO/i).getByRole('button', { name: 'Sabrina', exact: true }).click()
await L(/SAO JOAO/i).getByRole('button', { name: 'Tudo', exact: true }).click()
resumo = (await p.locator('.imp-resumo-divisoes').innerText()).replace(/\s+/g, ' ')
ok(/Sabrina R\$\s?130,00 3 compras/.test(resumo) && /Você fica com R\$\s?70,00/.test(resumo), `resumo: Sabrina R$ 130 em 3 compras; você fica com R$ 70 (${resumo.slice(0, 110)})`)
// 4) Tirar
await L(/SAO JOAO/i).getByRole('button', { name: /Tirar a divisão/ }).click()
resumo = (await p.locator('.imp-resumo-divisoes').innerText()).replace(/\s+/g, ' ')
ok(/Sabrina R\$\s?70,00 2 compras/.test(resumo), `"Tirar" volta o resumo para R$ 70 em 2 compras (${resumo.slice(0, 70)})`)
// 5) Outro valor… abre o cartão com a divisão
await L(/SAO JOAO/i).getByRole('button', { name: 'dividir', exact: true }).click()
await L(/SAO JOAO/i).getByRole('button', { name: 'Sabrina', exact: true }).click()
await L(/SAO JOAO/i).getByRole('button', { name: /Outro valor/ }).click()
ok((await L(/SAO JOAO/i).locator('details.imp-dividir[open]').count()) === 1, '"Outro valor…" abre o cartão na divisão completa, com a pessoa já escolhida')
ok((await L(/SAO JOAO/i).getByLabel('Quem paga a parte').inputValue()) === 'Sabrina', 'a pessoa vem preenchida (Sabrina)')
// confirmação
await p.getByRole('button', { name: /Continuar para confirmar/ }).click()
await p.waitForSelector('.imp-confirmar-grade')
const grav = (await p.locator('.imp-gravar').innerText()).replace(/\s+/g, ' ')
ok(/2 divisões com outras pessoas/.test(grav) && /Sabrina R\$\s?70,00 \(2\)/.test(grav), `a confirmação mostra o subtotal por pessoa (${grav.slice(grav.indexOf('2 divis'), grav.indexOf('2 divis') + 90)})`)
await p.getByRole('button', { name: 'Confirmar importação' }).click()
for (let i = 0; i < 40 && escritas.filter(([t, m]) => t === 'divisoes' && m === 'POST').length < 2; i++) await p.waitForTimeout(100)
const refs = escritas.filter(([t, m]) => t === 'divisoes' && m === 'POST').map(([, , c]) => [].concat(c)[0].ref_id).sort().join(',')
ok(refs === 'nova-0,nova-1', `grava as 2 divisões nas compras certas (${refs})`)
ok((await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, 'sem rolagem horizontal')
await cel.close()
ok(erros.length === 0, `sem erros de JavaScript ${erros.slice(0, 2).join(' | ').slice(0, 160)}`)
await browser.close(); srv.close()
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTUDO OK')
process.exit(falhas.length ? 1 : 0)
