// Teste de Divididos: 📞 nos cartões das pessoas (cadastrar, mudar e remover o WhatsApp). Rode com: bash scripts/e2e/rodar-divididos-telefone-cartao.sh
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
    if (tabela === 'config' && req.method() === 'POST') { const c = JSON.parse(req.postData() || '{}'); escritas.push([tabela, 'POST', c, url.search]); DB.config = [...(DB.config || []).filter((x) => x.chave !== c.chave), c]; return json([c]) }
    if (req.method() === 'GET') return json(DB[tabela] || [])
    if (['fixos_valores', 'fixos', 'rendas', 'orcamentos', 'metas_movimentos', 'divisoes_repasses', 'divisoes', 'config'].includes(tabela) && ['POST', 'PATCH'].includes(req.method())) escritas.push([tabela, req.method(), JSON.parse(req.postData() || 'null'), url.search])
    return json([])
  })
  await ctx.addInitScript((s) => { localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)) }, sessao)
  return ctx
}
const erros = []
const cp = (id, data, descricao, valor) => ({ id, data_compra: data, descricao, categoria: 'Casa', subcategoria: 'Outros', pessoa: 'Giovanna', cartao_id: 'c1', valor_total: valor, parcelas: 1, origem: 'manual', pago: false, fatura_mes: null })
for (const [nome, vp] of [['celular', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 800 }]]) {
  escritas.length = 0
  DB.compras = [cp('r1', '2026-10-10', 'RODIZIO', 100)]
  DB.divisoes = [{ id: 'd1', tipo: 'compra', ref_id: 'r1', pessoa: 'Mãe', modo: 'valor', valor: 40, criada_em: '2026-10-12T00:00:00Z' }, { id: 'd3', tipo: 'compra', ref_id: 'r1', pessoa: 'Rose', modo: 'valor', valor: 10, criada_em: '2026-10-12T00:00:00Z' }]
  DB.divisoes_repasses = []
  DB.config = [{ chave: 'telefones_pessoas', valor: { Rose: '5521987654321' } }]
  const ctx = await abrir(vp)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(e.message))
  await p.goto(`http://127.0.0.1:${PORTA}/#/divididos`)
  await p.waitForSelector('.dv-quem')
  ok((await p.locator('.dv-quem-tel').count()) === 2, `${nome}: cada pessoa tem o seu 📞 (Mãe e Rose; "Todas" não)`)
  const rose = p.getByRole('button', { name: /Telefone de Rose/ })
  const mae = p.getByRole('button', { name: /Adicionar o telefone de Mãe/ })
  ok((await rose.count()) === 1 && /21\) 98765-4321/.test(await rose.getAttribute('aria-label')), `${nome}: a Rose já tem número e o ícone mostra "(21) 98765-4321" no nome acessível`)
  ok((await mae.count()) === 1, `${nome}: a Mãe ainda sem número oferece "Adicionar o telefone de Mãe"`)
  // tocar no 📞 NÃO filtra por pessoa
  await mae.click()
  const dlg = p.getByRole('dialog', { name: 'Telefone de Mãe' })
  await dlg.waitFor()
  ok((await p.locator('.dv-quem-card[aria-pressed=true]').count()) === 0 || /Todas/.test(await p.locator('.dv-quem-card[aria-pressed=true]').first().innerText()), `${nome}: abrir o telefone não aplica o filtro da pessoa`)
  await dlg.locator('#tp-tel').fill('12345')
  await dlg.getByRole('button', { name: 'Salvar' }).click()
  ok(/Número inválido/.test(await dlg.locator('#tp-ajuda').innerText()) && escritas.length === 0, `${nome}: número inválido avisa e não grava`)
  await dlg.locator('#tp-tel').fill('(11) 91234-5678')
  await dlg.locator('#tp-tel').press('Enter')
  for (let i = 0; i < 30 && !escritas.some(([t]) => t === 'config'); i++) await p.waitForTimeout(100)
  const e = escritas.find(([t]) => t === 'config')
  ok(e && e[2].valor?.['Mãe'] === '5511912345678' && e[2].valor?.['Rose'] === '5521987654321', `${nome}: Enter salva a Mãe sem perder o número da Rose (${JSON.stringify(e?.[2]?.valor)})`)
  await dlg.waitFor({ state: 'detached' })
  await p.getByRole('button', { name: /Telefone de Mãe: \(11\) 91234-5678/ }).waitFor()
  ok(true, `${nome}: o ícone da Mãe passa a mostrar o número salvo`)
  if (nome === 'celular') {
    await p.getByRole('button', { name: /Telefone de Mãe/ }).click()
    const d2 = p.getByRole('dialog', { name: 'Telefone de Mãe' })
    ok((await d2.locator('#tp-tel').inputValue()) === '(11) 91234-5678', 'ao reabrir, o número vem formatado')
    const href = await d2.getByRole('link', { name: 'Abrir conversa' }).getAttribute('href')
    ok(href.startsWith('https://wa.me/5511912345678'), `"Abrir conversa" leva direto ao WhatsApp da Mãe (${href})`)
    await d2.locator('#tp-tel').fill('')
    await d2.getByRole('button', { name: 'Remover número' }).click()
    for (let i = 0; i < 30 && escritas.filter(([t]) => t === 'config').length < 2; i++) await p.waitForTimeout(100)
    const e2 = escritas.filter(([t]) => t === 'config')[1]
    ok(e2 && !('Mãe' in e2[2].valor) && e2[2].valor.Rose === '5521987654321', 'apagar o campo e salvar remove só o número da Mãe')
  }
  ok((await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, `${nome}: sem rolagem horizontal`)
  await ctx.close()
}
ok(erros.length === 0, `sem erros de JavaScript ${erros.slice(0, 2).join(' | ').slice(0, 160)}`)
await browser.close(); srv.close()
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTUDO OK')
process.exit(falhas.length ? 1 : 0)
