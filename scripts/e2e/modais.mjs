// Teste das janelas de cadastro: botão ×, 'falta preencher', Enter salva. Rode com: bash scripts/e2e/rodar-modais.sh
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
    if (['fixos_valores', 'fixos', 'rendas', 'orcamentos', 'metas_movimentos', 'divisoes_repasses', 'divisoes', 'cartoes', 'fixos', 'reserva_fontes'].includes(tabela) && ['POST', 'PATCH'].includes(req.method())) escritas.push([tabela, req.method(), JSON.parse(req.postData() || 'null'), url.search])
    return json([])
  })
  await ctx.addInitScript((s) => { localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)) }, sessao)
  return ctx
}
const erros = []
DB.cartoes = [{ id: 'c1', nome: 'Nubank', titular: 'Giovanna', fechamento: 3, vencimento: 25, ativo: true, limite: 8000 }]
for (const [nome, vp] of [['celular', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 800 }]]) {
  escritas.length = 0
  const ctx = await abrir(vp)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(e.message))
  // ---- Cartões: × fecha, falta preencher, Enter salva
  await p.goto(`http://127.0.0.1:${PORTA}/#/cartoes`)
  await p.getByRole('button', { name: '+ Novo cartão' }).click()
  const m = p.locator('.modal')
  await m.waitFor()
  ok((await m.locator(':scope > .modal-fechar').count()) === 1 && (await m.locator('.modal-fechar').getAttribute('aria-label')) === 'Fechar', `${nome}: a janela tem o botão × (Fechar)`)
  ok(/Para salvar, falta:\s*o nome do cartão/.test(await m.locator('.falta-preencher').innerText()), `${nome}: Salvar apagado explica o que falta ("o nome do cartão")`)
  await m.locator('.modal-fechar').click()
  ok((await p.locator('.modal').count()) === 0, `${nome}: o × fecha a janela`)
  await p.getByRole('button', { name: '+ Novo cartão' }).click()
  await p.locator('.modal').waitFor()
  await p.locator('.modal input').first().fill('Inter')
  ok((await p.locator('.falta-preencher.falta').count()) === 0, `${nome}: preenchendo o nome o aviso some`)
  await p.locator('.modal input').first().press('Enter')
  for (let i = 0; i < 30 && !escritas.some(([t, mt]) => t === 'cartoes' && mt === 'POST'); i++) await p.waitForTimeout(100)
  const e = escritas.find(([t, mt]) => t === 'cartoes' && mt === 'POST')
  ok(e && [].concat(e[2])[0].nome === 'Inter', `${nome}: Enter no campo salva o cartão (${JSON.stringify([].concat(e?.[2])[0])?.slice(0, 60)})`)
  // ---- Contas fixas: falta valor/categoria
  await p.goto(`http://127.0.0.1:${PORTA}/#/fixos`)
  await p.getByRole('button', { name: '+ Novo fixo' }).click()
  await p.locator('.modal').waitFor()
  const falta = await p.locator('.modal .falta-preencher').innerText()
  ok(/o nome/.test(falta) && /o valor/.test(falta), `${nome}: Contas fixas mostra "falta: o nome, o valor" (${falta.replace(/\s+/g, ' ')})`)
  await p.keyboard.press('Escape')
  ok((await p.locator('.modal').count()) === 0, `${nome}: Esc continua fechando`)
  // ---- Compras: a janela mais usada
  await p.goto(`http://127.0.0.1:${PORTA}/#/compras`)
  await p.getByRole('button', { name: '+ Nova compra' }).first().click()
  const mc = p.locator('.modal'); await mc.waitFor()
  if (process.env.FOTO && nome === 'celular') await p.screenshot({ path: process.env.FOTO + '/compra.png' })
  const f1 = (await mc.locator('.falta-preencher').innerText()).replace(/\s+/g, ' ')
  ok(/descrição/.test(f1) && /valor/.test(f1), `${nome}: Nova compra mostra o que falta (${f1})`)
  await mc.getByLabel(/^Nome \(como aparece/).fill('Padaria')
  await mc.getByLabel(/^Valor total/).fill('42,50')
  const f2 = (await mc.locator('.falta-preencher').innerText()).replace(/\s+/g, ' ')
  ok(!/descrição|valor/.test(f2), `${nome}: preenchendo descrição e valor, eles saem do aviso (${f2})`)
  await mc.locator('.modal-fechar').click()
  ok((await p.locator('.modal').count()) === 0, `${nome}: o × fecha a compra sem gravar`)
  ok(!escritas.some(([t]) => t === 'compras'), `${nome}: fechar não grava nada em compras`)
  // ---- Metas: "+ Nova meta" leva até o formulário; Dívidas vazio não duplica o botão
  await p.goto(`http://127.0.0.1:${PORTA}/#/metas`)
  await p.getByRole('button', { name: '+ Nova meta' }).first().click()
  await p.waitForTimeout(900)
  const campo = p.locator('#nova-meta input').first()
  const caixa = await campo.boundingBox()
  ok(caixa && caixa.y >= 0 && caixa.y < (nome === 'celular' ? 844 : 800), `${nome}: "+ Nova meta" rola até o formulário (campo em y=${caixa && Math.round(caixa.y)})`)
  await p.goto(`http://127.0.0.1:${PORTA}/#/dividas`)
  await p.waitForSelector('.estado-vazio')
  ok((await p.getByRole('button', { name: '+ Dívida' }).count()) === 1, `${nome}: sem dívidas, só um botão "+ Dívida"`)
  // ---- Reserva: lugar
  await p.goto(`http://127.0.0.1:${PORTA}/#/reserva`)
  await p.getByRole('button', { name: '+ Adicionar lugar' }).click()
  await p.locator('.modal').waitFor()
  ok(/falta:\s*o nome do lugar, o valor/.test((await p.locator('.modal .falta-preencher').innerText()).replace(/\s+/g, ' ')), `${nome}: Reserva mostra o que falta (nome do lugar e valor)`)
  // Faturas: janela de lançar fatura explica o que falta
  await p.goto(`http://127.0.0.1:${PORTA}/#/faturas`)
  await p.getByRole('button', { name: '+ Lançar fatura' }).first().click()
  await p.locator('.modal').waitFor()
  ok((await p.locator('.modal .falta-preencher.falta').count()) === 1, `${nome}: lançar fatura mostra o que falta antes de preencher`)
  await p.locator('.modal .modal-fechar').click()
  await p.goto(`http://127.0.0.1:${PORTA}/#/reserva`)
  await p.getByRole('button', { name: '+ Adicionar lugar' }).click()
  await p.locator('.modal').waitFor()
  // rodapé acompanha a rolagem e os botões ficam visíveis
  const rodape = await p.locator('.modal-footer').evaluate((el) => getComputedStyle(el).position)
  ok(rodape === 'sticky', `${nome}: o rodapé com Salvar/Cancelar fica fixo ao rolar a janela`)
  ok((await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, `${nome}: sem rolagem horizontal`)
  await ctx.close()
}
// diálogos de pergunta não ganham ×
{
  const ctx = await abrir({ width: 1280, height: 800 })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(e.message))
  DB.fixos = [{ id: 'f1', nome: 'Aluguel', valor: 1500, ativo: true, dia_vencimento: 5, mes_inicio: '2026-01', categoria: 'Moradia', subcategoria: 'Aluguel', pessoa: 'Giovanna', cartao_id: null, variavel: false }]
  await p.goto(`http://127.0.0.1:${PORTA}/#/fixos`)
  await p.getByRole('button', { name: 'Pausar' }).first().click()
  await p.locator('.modal[data-dialogo]').waitFor()
  ok((await p.locator('.modal[data-dialogo] .modal-fechar').count()) === 0, 'o diálogo de confirmação (Pausar) não recebe ×: já tem Cancelar/Confirmar')
  await ctx.close()
}
ok(erros.length === 0, `sem erros de JavaScript ${erros.slice(0, 2).join(' | ').slice(0, 160)}`)
await browser.close(); srv.close()
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTUDO OK')
process.exit(falhas.length ? 1 : 0)
