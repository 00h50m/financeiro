// Teste do Inbox: indicadores, grupos (prontos x precisam de você), confirmar em lote e resolvidos em lista. Rode com: bash scripts/e2e/rodar-inbox.sh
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
const CART = [{ id: 'c1', nome: 'Nubank', titular: 'Giovanna', fechamento: 3, vencimento: 25, ativo: true, limite: 8000 }, { id: 'c2', nome: 'Mercado Pago', titular: 'Giovanna', fechamento: 3, vencimento: 25, ativo: true, limite: 3000 }]
const CATS = [{ id: 'k1', nome: 'Alimentação', subcategorias: ['Mercado'] }, { id: 'k2', nome: 'Assinaturas', subcategorias: ['Outros'] }]
const PESS = [{ id: 'p1', nome: 'Giovanna', cor: 'purple', apelidos: [] }]
const fx = (id, nome, valor, extra) => ({ id, nome, valor, ativo: true, dia_vencimento: 10, mes_inicio: '2026-01', categoria: 'Assinaturas', subcategoria: 'Outros', pessoa: 'Giovanna', ...extra })
const DB = {
  cartoes: CART, categorias: CATS, pessoas: PESS, rendas: ['2026-09', '2026-10', '2026-11', '2026-12'].map((mes) => ({ mes, giovanna: 8000, sabrina: 3000, extra_sabrina: 0, mesada: 0, outros: 0 })),
  fixos: [fx('fn', 'Netflix', 59.9, { cartao_id: 'c1', variavel: true }), fx('fs', 'Spotify', 21.9, { cartao_id: null, variavel: false }), fx('fa', 'Aluguel', 1800, { categoria: 'Moradia', subcategoria: 'Aluguel', pessoa: null, mes_fim: '2026-09' }), fx('fl', 'Luz', 210, { variavel: true, categoria: 'Moradia', subcategoria: 'Luz', dia_vencimento: 12 })],
  fixos_valores: [], orcamentos: [{ id: 'o1', categoria: 'Alimentação', valor: 500 }], metas: [{ id: 'm1', nome: 'Viagem', tipo: 'objetivo', valor_alvo: 3000, prazo: null, prioridade: 2, ativa: true }], metas_movimentos: [{ id: 'mv1', meta_id: 'm1', data: '2026-10-10', tipo: 'aporte', valor: 750 }], fixos_pagamentos: [], compras_pagamentos: [], faturas: [], eventos_financeiros: [], importacoes_fatura: [], compras: [{ id: 'cc1', data_compra: '2026-10-20', descricao: 'MERCADO', categoria: 'Alimentação', subcategoria: 'Mercado', pessoa: 'Giovanna', cartao_id: 'c1', valor_total: 620, parcelas: 1, origem: 'manual', pago: false, fatura_mes: null }],
}
DB.divisoes = []
DB.divisoes_repasses = []
const escritas = []; const rpcs = []
const sessao = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 99999, expires_at: 4102444800, user: { id: 'u1', email: 'gi@teste.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } }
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
      if (rpc[1] === 'aplicar_importacao') return json({ importacao_id: corpo.p_importacao, status_importacao: 'concluida', status_conciliacao: corpo.p_dados.status_conciliacao, criadas: corpo.p_dados.compras.length, atualizadas: 0, movidas: 0, ids: [] })
      return json({ salvo: true })
    }
    const tabela = url.pathname.replace('/rest/v1/', '')
    if (req.method() === 'GET') return json(DB[tabela] || [])
    if (['fixos_valores', 'fixos', 'rendas', 'orcamentos', 'metas_movimentos', 'divisoes_repasses', 'divisoes'].includes(tabela) && ['POST', 'PATCH'].includes(req.method())) escritas.push([tabela, req.method(), JSON.parse(req.postData() || 'null'), url.search])
    return json([])
  })
  await ctx.addInitScript((s) => { localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)) }, sessao)
  return ctx
}
const erros = []
const ev = (id, descricao, valor, extra) => ({ id, origem: 'android_notification', app_origem: 'Nubank', id_externo: id, descricao_original: descricao, descricao_normalizada: null, valor, data_evento: '2026-11-14', parcelas: 1, categoria: 'Alimentação', subcategoria: 'Mercado', cartao_id: 'c1', pessoa_id: 'p1', forma_pagamento: 'cartao', pago: null, faltando: [], status: 'pendente', match_nivel: 'nenhum', match_compra_id: null, contexto: {}, ...extra })
for (const [nome, vp] of [['celular', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 800 }]]) {
  rpcs.length = 0
  DB.eventos_financeiros = [
    ev('e1', 'PADARIA DO ZE', 25), ev('e2', 'MERCADO CENTRAL', 100),
    ev('e3', 'LOJA NOVA', 60, { categoria: null, subcategoria: null, faltando: ['categoria'], status: 'aguardando_dados' }),
    ev('e4', 'FARMACIA', 40, { match_nivel: 'provavel', match_compra_id: 'x1' }),
    ev('e5', 'UBER', 15, { status: 'confirmado' }),
  ]
  DB.compras = []
  const ctx = await abrir(vp)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(e.message))
  await p.goto(`http://127.0.0.1:${PORTA}/#/inbox`)
  await p.waitForSelector('.indicadores')
  const ind = (await p.locator('.indicadores').innerText()).replace(/\s+/g, ' ')
  ok(/Pendentes 4/i.test(ind) && /R\$\s?225,00/.test(ind) && /Prontos para confirmar 2/i.test(ind), `${nome}: indicadores: 4 pendentes, R$ 225,00, 2 prontos (${ind.slice(0, 120)})`)
  const titulos = (await p.locator('.grupo-nome').allInnerTexts()).map((t) => t.trim())
  ok(titulos.includes('Prontos para confirmar') && titulos.includes('Precisam de você'), `${nome}: dois grupos (${titulos.join(' | ')})`)
  ok((await p.locator('.grupo-cab', { hasText: 'Prontos para confirmar' }).innerText()).includes('2 lançamentos') && (await p.locator('.grupo-cab', { hasText: 'Precisam de você' }).innerText()).includes('2 lançamentos'), `${nome}: cada grupo mostra quantos lançamentos tem`)
  ok((await p.locator('.fx-lista[aria-label="Resolvidos recentemente"] .fx-item').count()) === 1 && (await p.locator('table').count()) === 0, `${nome}: resolvidos em lista (sem tabela)`)
  const botao = p.getByRole('button', { name: 'Confirmar os 2 prontos' })
  ok((await botao.count()) === 1, `${nome}: botão "Confirmar os 2 prontos" só com os prontos (a loja sem categoria e a que parece duplicada ficam de fora)`)
  await p.locator('.grupo-cab', { hasText: 'Precisam de você' }).click()
  ok((await p.getByText('LOJA NOVA').count()) === 0, `${nome}: o grupo "Precisam de você" recolhe`)
  await p.locator('.grupo-cab', { hasText: 'Precisam de você' }).click()
  if (nome === 'celular') {
    await botao.click()
    const dlg = p.getByRole('dialog')
    ok(/2 compras/.test(await dlg.innerText()) && /R\$\s?125,00/.test(await dlg.innerText()), 'a confirmação em lote cita 2 compras e R$ 125,00')
    ok(rpcs.filter(([n]) => n === 'confirmar_evento').length === 0, 'nada é lançado antes de confirmar')
    await dlg.getByRole('button', { name: 'Lançar 2' }).click()
    for (let i = 0; i < 40 && rpcs.filter(([n]) => n === 'confirmar_evento').length < 2; i++) await p.waitForTimeout(100)
    const ids = rpcs.filter(([n]) => n === 'confirmar_evento').map(([, c]) => c.p_evento).sort().join(',')
    ok(ids === 'e1,e2', `confirma só os 2 prontos (${ids})`)
    await p.getByText(/2 compras lançadas/).waitFor()
    ok(true, 'avisa "2 compras lançadas"')
  } else {
    await p.getByPlaceholder(/Busque por nome/).fill('uber')
    ok((await p.getByText('Nenhum pendente com esses filtros').count()) === 1, `${nome}: busca sem pendentes mostra o estado vazio com ação de limpar`)
  }
  ok((await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, `${nome}: sem rolagem horizontal`)
  await ctx.close()
}
{
  DB.eventos_financeiros = []
  const ctx = await abrir({ width: 390, height: 844 })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(e.message))
  await p.goto(`http://127.0.0.1:${PORTA}/#/inbox`)
  await p.waitForSelector('.indicadores')
  ok((await p.getByText('Nada pendente').count()) >= 1 && /tudo em dia/.test(await p.locator('.indicadores').innerText()), 'sem nada pendente: "Nada pendente" e "tudo em dia"')
  await ctx.close()
}
ok(erros.length === 0, `sem erros de JavaScript ${erros.slice(0, 2).join(' | ').slice(0, 160)}`)
await browser.close(); srv.close()
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTUDO OK')
process.exit(falhas.length ? 1 : 0)
