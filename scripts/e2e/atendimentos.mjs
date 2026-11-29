// Teste da tela Atendimentos (perfil esteticista): indicadores, agenda em lista, clientes, serviços, pacotes e produtos. Rode com: bash scripts/e2e/rodar-atendimentos.sh
/* global process, console, window, document, localStorage */
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { join, extname } from 'node:path'
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'))
const DIST = process.env.DIST, PORTA = Number(process.env.PORTA_E2E || 5188)
const falhas = []
const ok = (c, m) => { console.log(`${c ? 'OK ' : 'ERRO'} ${m}`); if (!c) falhas.push(m) }
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }
const srv = createServer((req, res) => { const c = new URL(req.url, 'http://x').pathname; const a = existsSync(join(DIST, c)) && c !== '/' ? join(DIST, c) : join(DIST, 'index.html'); res.writeHead(200, { 'content-type': TIPOS[extname(a)] || 'application/octet-stream' }); res.end(readFileSync(a)) }).listen(PORTA)
const SB = 'http://localhost:54321'
const CART = [{ id: 'c1', nome: 'Nubank', titular: 'Maria', fechamento: 3, vencimento: 25, ativo: true, limite: 8000 }]
const CATS = [{ id: 'k1', nome: 'Alimentação', subcategorias: ['Mercado'] }]
const PESS = [{ id: 'p1', nome: 'Maria', cor: 'purple', apelidos: [] }]
const DB = { cartoes: CART, categorias: CATS, pessoas: PESS, compras: [], fixos: [], rendas: [], fixos_pagamentos: [], compras_pagamentos: [], faturas: [], eventos_financeiros: [], orcamentos: [], atendimentos: [], clientes: [], servicos: [], pacotes: [], produtos: [], vendas_produtos: [] }
const sessao = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 99999, expires_at: 4102444800, user: { id: 'u1', email: 'maria@teste.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } }
const escritas = []
const browser = await chromium.launch()
async function abrir(vp) {
  const ctx = await browser.newContext({ viewport: vp, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' })
  await ctx.clock.install({ time: new Date('2026-10-15T15:00:00Z') })
  await ctx.route(`${SB}/**`, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/*' }, body: JSON.stringify(b) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    if (url.pathname.startsWith('/auth/v1')) return json({ user: sessao.user })
    if (url.pathname.includes('/rpc/')) return json({})
    const tabela = url.pathname.replace('/rest/v1/', '')
    if (req.method() !== 'GET') escritas.push([tabela, req.method(), JSON.parse(req.postData() || 'null'), url.search])
    if (req.method() === 'GET') return json(DB[tabela] || [])
    return json([])
  })
  await ctx.addInitScript((s) => { localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)) }, sessao)
  return ctx
}
const erros = []
const cli = (id, nome, extra) => ({ id, nome, telefone: '11912345678', ativo: true, ...extra })
const at = (id, cliente, data, status, extra) => ({ id, cliente_id: cliente, servico_id: 's1', servico_nome: 'Limpeza de pele', data, horario: '14:00', duracao_min: 60, valor: 180, custo_material: 25, status, pago: false, ...extra })
DB.clientes = [cli('c1', 'Ana Souza'), cli('c2', 'Bia Lima', { telefone: '' })]
DB.servicos = [{ id: 's1', nome: 'Limpeza de pele', preco: 180, duracao_min: 60, custo_material: 25, ativo: true, retorno_dias: 30 }]
DB.atendimentos = [at('a1', 'c1', '2026-10-15', 'agendado'), at('a2', 'c1', '2026-10-10', 'realizado', { pago: false }), at('a3', 'c2', '2026-10-12', 'cancelado')]
DB.pacotes = [{ id: 'pk1', cliente_id: 'c1', nome: 'Pacote 5 limpezas', valor: 800, sessoes_total: 5, data_venda: '2026-10-02', pago: false, ativo: true }]
DB.produtos = [{ id: 'pr1', nome: 'Creme facial', preco: 60, custo: 30, estoque: 1, ativo: true }, { id: 'pr2', nome: 'Sérum', preco: 90, custo: 40, estoque: 8, ativo: true }]
DB.vendas_produtos = []
for (const [nome, vp] of [['celular', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 800 }]]) {
  escritas.length = 0
  const ctx = await abrir(vp)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(e.message))
  await p.goto(`http://127.0.0.1:${PORTA}/#/atendimentos`)
  await p.waitForSelector('.indicadores')
  ok((await p.locator('.indicadores .indicador').count()) === 4 && (await p.locator('table').count()) === 0, `${nome}: 4 indicadores e nenhuma tabela`)
  const ind = (await p.locator('.indicadores').innerText()).replace(/\s+/g, ' ')
  ok(/Faturado/i.test(ind) && /Previsto/i.test(ind) && /A receber/i.test(ind), `${nome}: Faturado, Previsto e A receber (${ind.slice(0, 90)})`)
  const dias = await p.locator('.at-dia-titulo').allInnerTexts()
  ok(dias.length === 3 && /Hoje/.test(dias.find((d) => /15\/10/.test(d)) || ''), `${nome}: a agenda agrupa por dia e destaca "Hoje" (${dias.map((d) => d.replace(/\s+/g, ' ')).join(' | ')})`)
  const hojeItem = p.locator('.at-dia', { hasText: 'Hoje' }).locator('.fx-item')
  ok(/14:00 · Ana Souza/.test(await hojeItem.innerText()) && (await hojeItem.getByRole('button', { name: '✓ Realizado' }).count()) === 1, `${nome}: o atendimento de hoje mostra ✓ Realizado`)
  const feito = p.locator('.fx-item', { hasText: 'a receber' }).first()
  ok((await feito.getByRole('button', { name: 'Marcar recebido' }).count()) === 1, `${nome}: o realizado não pago oferece "Marcar recebido" e o selo "a receber"`)
  if (nome === 'celular') {
    await hojeItem.getByRole('button', { name: '✓ Realizado' }).click()
    const dlg = p.getByRole('dialog').or(p.locator('.modal')).first()
    await dlg.waitFor()
    await dlg.getByRole('button', { name: 'Já recebi' }).click()
    for (let i = 0; i < 30 && !escritas.some(([t]) => t === 'atendimentos'); i++) await p.waitForTimeout(100)
    const e = escritas.find(([t]) => t === 'atendimentos')
    const c = [].concat(e?.[2])[0]
    ok(c && c.id === 'a1' && c.status === 'realizado' && c.pago === true, `marcar realizado + já recebi grava status=realizado e pago (${JSON.stringify(c)?.slice(0, 110)})`)
  }
  // clientes
  await p.getByRole('button', { name: /^Clientes/ }).click()
  const cl = p.locator('.fx-lista[aria-label="Clientes"] .fx-item')
  ok((await cl.count()) === 2 && /deve/.test(await cl.first().innerText()), `${nome}: clientes em lista, com "deve R$ …" quando há valor a receber`)
  ok((await cl.first().getByRole('link', { name: 'WhatsApp' }).count()) === 1 && (await cl.nth(1).getByRole('link', { name: 'WhatsApp' }).count()) === 0, `${nome}: WhatsApp só para quem tem telefone`)
  // serviços
  await p.getByRole('button', { name: /^Serviços/ }).click()
  ok(/Limpeza de pele/.test(await p.locator('.fx-lista[aria-label="Serviços"]').innerText()) && /volta a cada 30 dias/.test(await p.locator('.fx-lista[aria-label="Serviços"]').innerText()) && (await p.locator('table').count()) === 0, `${nome}: serviços em lista com preço, duração, sobra e retorno`)
  // pacotes
  const abaPac = p.getByRole('button', { name: /^Pacotes/ })
  if (await abaPac.count()) {
    await abaPac.click()
    const pk = p.locator('.fx-lista[aria-label="Pacotes"] .fx-item')
    ok(/0 de 5 sessões feitas/.test(await pk.innerText()) && (await pk.getByRole('progressbar').count()) === 1 && (await pk.getByRole('button', { name: 'Marcar sessão' }).count()) === 1, `${nome}: pacote com progresso (0 de 5) e "Marcar sessão"`)
  }
  // produtos
  const abaProd = p.getByRole('button', { name: /^Produtos/ })
  if (await abaProd.count()) {
    await abaProd.click()
    const pr = p.locator('.fx-lista[aria-label="Produtos"] .fx-item')
    ok(/estoque baixo/i.test(await pr.first().innerText()) && !/estoque baixo/i.test(await pr.nth(1).innerText()), `${nome}: produto com 1 em estoque ganha o selo "estoque baixo"`)
    ok((await pr.first().getByRole('button', { name: 'Vender' }).count()) === 1, `${nome}: cada produto tem "Vender"`)
  }
  ok((await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, `${nome}: sem rolagem horizontal`)
  await ctx.close()
}
// vazio
{
  DB.clientes = []; DB.atendimentos = []; DB.servicos = []; DB.pacotes = []; DB.produtos = []
  const ctx = await abrir({ width: 390, height: 844 })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(e.message))
  await p.goto(`http://127.0.0.1:${PORTA}/#/atendimentos`)
  await p.waitForSelector('.estado-vazio')
  ok(/primeira cliente/.test(await p.locator('.estado-vazio').innerText()) && (await p.locator('.estado-vazio .btn').count()) === 1, 'sem clientes: convite com botão "+ Cliente"')
  await ctx.close()
}
// janelas de cadastro: aviso do que falta e botão ×
{
  DB.clientes = [cli('c1', 'Ana Souza')]; DB.servicos = [{ id: 's1', nome: 'Limpeza de pele', preco: 180, duracao_min: 60, custo_material: 25, ativo: true }]; DB.produtos = [{ id: 'pr1', nome: 'Creme', preco: 60, custo: 30, estoque: 5, ativo: true }]; DB.pacotes = []; DB.atendimentos = []
  const ctx = await abrir({ width: 390, height: 844 })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(e.message))
  await p.goto(`http://127.0.0.1:${PORTA}/#/atendimentos`)
  const abrirJanela = async (aba, botao, esperado, rotulo) => {
    if (aba) await p.getByRole('button', { name: aba }).click()
    await p.getByRole('button', { name: botao }).first().click()
    const m = p.locator('.modal'); await m.waitFor()
    const t = (await m.locator('.falta-preencher').innerText()).replace(/\s+/g, ' ')
    ok(esperado.test(t), `janela ${rotulo}: mostra o que falta (${t})`)
    await m.locator('.modal-fechar').click()
    ok((await p.locator('.modal').count()) === 0, `janela ${rotulo}: o × fecha`)
  }
  await abrirJanela(null, '+ Cliente', /falta:.*nome/, 'cliente')
  await abrirJanela(null, '+ Atendimento', /falta:/, 'atendimento')
  await abrirJanela(/^Serviços/, '+ Serviço', /falta:.*nome/, 'serviço')
  await abrirJanela(/^Produtos/, '+ Produto', /falta:.*nome/, 'produto')
  await abrirJanela(/^Produtos/, '+ Produto', /falta:.*nome/, 'produto (de novo)')
  await p.locator('.fx-lista[aria-label="Produtos"] .fx-item').first().getByRole('button', { name: 'Vender' }).click()
  const mv = p.locator('.modal'); await mv.waitFor()
  ok(await mv.locator('select').first().inputValue() === 'pr1' && !/falta:.*produto/.test(await mv.locator('.falta-preencher').innerText()), 'janela venda: aberta pelo produto já vem com ele escolhido e sem avisos')
  await mv.locator('.modal-fechar').click()
  await p.locator('button.btn-primary:not(.btn-sm)').filter({ hasText: /^Vender/ }).click()
  const mh = p.locator('.modal'); await mh.waitFor()
  ok(/falta:.*produto/.test(await mh.locator('.falta-preencher').innerText()), 'janela venda: aberta sem produto mostra "falta: o produto"')
  await mh.locator('.modal-fechar').click()
  await abrirJanela(/^Pacotes/, '+ Pacote', /falta:/, 'pacote')
  await ctx.close()
}
ok(erros.length === 0, `sem erros de JavaScript ${erros.slice(0, 2).join(' | ').slice(0, 160)}`)
await browser.close(); srv.close()
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTUDO OK')
process.exit(falhas.length ? 1 : 0)
