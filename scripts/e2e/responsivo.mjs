// Varredura de responsivo: todas as telas em vários tamanhos (rolagem lateral, elementos fora da tela, alvos de toque pequenos). Rode com: bash scripts/e2e/rodar-responsivo.sh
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
const ROTAS = ['inicio', 'pagamentos', 'compras', 'parcelamentos', 'divididos', 'inbox', 'busca', 'faturas', 'importar', 'cartoes', 'meuplano', 'renda', 'fixos', 'orcamento', 'metas', 'reserva', 'dividas', 'emprestimos', 'simulador', 'cenario', 'fechamento', 'aulas', 'analises', 'categorias', 'pessoas', 'regras', 'automacoes', 'config', 'backup']
const TAMANHOS = [[320, 568], [360, 740], [390, 844], [430, 932], [768, 1024], [1024, 768], [1280, 800], [1920, 1080]]
// roda dentro da página: acha rolagem lateral, elementos fora da tela e alvos de toque pequenos
const medir = () => {
  const W = window.innerWidth
  const visivel = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0' }
  const dentroDeRolagem = (el) => { for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') { const r = n.getBoundingClientRect(); if (r.right <= W + 1 && r.left >= -1) return true } } return false }
  const nome = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`
  const fora = []
  for (const el of document.querySelectorAll('body *')) {
    if (!visivel(el) || el.closest('.sidebar')) continue // o menu lateral fechado fica fora da tela de propósito
    const r = el.getBoundingClientRect()
    if ((r.right > W + 1 || r.left < -1) && !dentroDeRolagem(el) && getComputedStyle(el).position !== 'fixed') fora.push(`${nome(el)} (${Math.round(r.left)}→${Math.round(r.right)})`)
  }
  const pequenos = []
  for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab]')) {
    if (!visivel(el)) continue
    const r = el.getBoundingClientRect()
    if (r.height < 28 || r.width < 28) {
      // toque de verdade: um ponto 9px acima/abaixo (e à esquerda/direita) do botão ainda aciona ele? (área invisível) ou ele está dentro de um rótulo clicável
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2
      const acerta = (x, y) => { const e = document.elementFromPoint(x, y); return e && (e === el || el.contains(e)) }
      const alturaOk = r.height >= 28 || (acerta(cx, r.top - 7) && acerta(cx, r.bottom + 7))
      const larguraOk = r.width >= 28 || (acerta(r.left - 4, cy) && acerta(r.right + 4, cy))
      const rotulo = el.closest('label')
      if ((alturaOk && larguraOk) || (rotulo && rotulo.getBoundingClientRect().height >= 24 && el.tagName === 'INPUT')) continue
    }
    if (r.height < 28 || r.width < 28) pequenos.push(`${nome(el)} ${Math.round(r.width)}×${Math.round(r.height)} "${(el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 18)}"`)
  }
  return { lateral: document.documentElement.scrollWidth - W, fora: [...new Set(fora)].slice(0, 4), pequenos: [...new Set(pequenos)] }
}
const relatorio = []
for (const [w, h] of TAMANHOS) {
  const ctx = await abrir({ width: w, height: h })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(`${w}px: ${e.message}`))
  for (const r of ROTAS) {
    await p.goto(`http://127.0.0.1:${PORTA}/#/${r}`)
    await p.waitForTimeout(450)
    const m = await p.evaluate(medir)
    const toque = w <= 768
    if (m.lateral > 1 || m.fora.length) relatorio.push(`[${w}px] /${r}: rolagem lateral ${m.lateral}px; fora da tela: ${m.fora.join('; ')}`)
    ok(m.lateral <= 1 && m.fora.length === 0, `${w}px /${r}: sem rolagem lateral nem elemento fora da tela`)
    if (toque && m.pequenos.length) relatorio.push(`[${w}px] /${r}: alvos de toque pequenos (<28px): ${m.pequenos.slice(0, 4).join('; ')}${m.pequenos.length > 4 ? ` (+${m.pequenos.length - 4})` : ''}`)
  }
  // janela de cadastro cabe na tela
  await p.goto(`http://127.0.0.1:${PORTA}/#/compras`)
  await p.getByRole('button', { name: '+ Nova compra' }).first().click()
  await p.locator('.modal').waitFor()
  const mm = await p.locator('.modal').boundingBox()
  ok(mm.x >= -1 && mm.x + mm.width <= w + 1 && mm.y >= -1 && mm.y + mm.height <= h + 1, `${w}px: janela Nova compra cabe na tela (${Math.round(mm.x)},${Math.round(mm.y)} ${Math.round(mm.width)}×${Math.round(mm.height)})`)
  const rod = await p.locator('.modal-footer').boundingBox()
  ok(rod.y + rod.height <= h + 1, `${w}px: botões Salvar/Cancelar visíveis sem rolar`)
  await ctx.close()
}
console.log('\n--- ACHADOS ---\n' + (relatorio.length ? relatorio.join('\n') : 'nenhum'))
ok(erros.length === 0, `sem erros de JavaScript ${erros.slice(0, 2).join(' | ').slice(0, 160)}`)
await browser.close(); srv.close()
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTUDO OK')
process.exit(falhas.length ? 1 : 0)
