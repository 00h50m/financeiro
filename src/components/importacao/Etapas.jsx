import { useEffect, useMemo, useState } from 'react'
import CartaoLinha from './CartaoLinha'
import PainelConciliacao from './PainelConciliacao'
import LinhaManual from './LinhaManual'
import { fmt, mesLabel, corPessoa } from '../../lib/utils'
import { valorParcelaLinha, resumirAnalise } from '../../lib/importacao'
import { divisaoDaLinha, parcelasDaCompraDaLinha, totalDaCompraDaLinha, resumoPorPessoa } from '../../lib/divisaoImportacao'
import CampoDinheiro from '../ui/CampoDinheiro'
import { reaisParaCentavos } from '../../lib/aulas'
import { pendenciasDoLote } from '../../lib/importacaoLote'
import { detalheDiferenca } from '../../lib/conciliacaoFatura'
import { confirmar } from '../../lib/dialogos'

const ROTULO_CONC = { conciliada: ['badge-green', 'Fatura conciliada'], parcial: ['badge-amber', 'Conciliação parcial'], pendente: ['badge-gray', 'Conciliação pendente'] }
const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// ============ 1. Selecionar ============
export function EtapaSelecionar({ a }) {
  const { arquivo, linhas, cartoes, cartaoId, mesFatura, modoValor, lendo, erro, rascunhos, importadas } = a
  const [totalTexto, setTotalTexto] = useState('')
  const soma = Math.round(linhas.filter((l) => l.valor !== '' && !Number.isNaN(Number(l.valor))).reduce((t, l) => t + Number(l.valor), 0) * 100) / 100
  const difBanco = arquivo?.totalBanco != null ? Math.round((soma - arquivo.totalBanco) * 100) / 100 : null
  const pronto = linhas.length > 0 && cartaoId && /^\d{4}-\d{2}$/.test(mesFatura)
  function aoDigitarTotal(t) {
    setTotalTexto(t)
    const c = t.trim() === '' ? null : reaisParaCentavos(t)
    if (t.trim() === '' || c != null) a.definirTotalBanco(c == null ? null : c / 100)
  }
  return (
    <div className="imp-etapa">
      {rascunhos.length > 0 && !arquivo && !lendo && (
        <div className="card imp-rascunhos">
          <b>Importações em andamento</b>
          <div className="cad-sub">Suas decisões ficaram salvas: continue de onde parou. Nada foi gravado ainda.</div>
          {rascunhos.map((r) => (
            <div key={r.id} className="imp-rascunho">
              <span><b>{r.arquivo_nome || 'Arquivo'}</b> · {mesLabel(r.mes)} · {(r.decisoes?.linhas || []).length} linhas <span className="cad-sub">· salva em {dataHora(r.atualizado_em)}</span></span>
              <span><button type="button" className="btn btn-primary btn-sm" onClick={() => a.retomar(r)}>Continuar</button> <button type="button" className="link-btn" onClick={async () => await confirmar('Descartar este rascunho? Nada foi gravado, só as suas decisões se perdem.') && a.descartar(r.id)}>descartar</button></span>
            </div>
          ))}
        </div>
      )}

      {importadas.length > 0 && !arquivo && !lendo && (
        <div className="card imp-importadas">
          <b>Faturas já importadas</b>
          <div className="cad-sub">A importação e a conciliação são coisas diferentes: reabra uma fatura para resolver o que ficou pendente. O app compara de novo com o que está lançado agora.</div>
          {importadas.map((l) => {
            const [cor, rot] = ROTULO_CONC[l.status_conciliacao] || ROTULO_CONC.pendente
            const cartao = cartoes.find((c) => c.id === l.cartao_id)
            const n = pendenciasDoLote(l)
            return (
              <div key={l.id} className="imp-rascunho">
                <span><b>{cartao?.nome || 'Cartão'}</b> · {mesLabel(l.mes)} <span className="cad-sub">· {l.arquivo_nome || 'arquivo'} · importada em {dataHora(l.concluida_em)}</span><br />
                  <span className="badge badge-blue">Importação concluída</span> <span className={`badge ${cor}`}>{rot}</span>{n > 0 && l.status_conciliacao !== 'conciliada' && <span className="cad-sub"> · {n} pendência{n === 1 ? '' : 's'} registrada{n === 1 ? '' : 's'}</span>}</span>
                <span><button type="button" className="btn btn-ghost btn-sm" onClick={() => a.reconferir(l)}>{l.status_conciliacao === 'conciliada' ? 'Rever' : 'Conferir de novo'}</button></span>
              </div>
            )
          })}
        </div>
      )}

      {!arquivo && (
        <div className="card imp-escolher">
          <div style={{ fontWeight: 600, marginBottom: 4 }}>Qual fatura você quer conferir?</div>
          <div className="cad-sub" style={{ marginBottom: 12 }}>Suba o PDF da fatura ou o CSV padronizado. O arquivo só é lido: nada é gravado até você confirmar no final.</div>
          <div className="imp-botoes-arquivo">
            <label className={`btn btn-primary ${lendo ? 'desabilitado' : ''}`}>PDF da fatura<input type="file" accept="application/pdf,.pdf" onChange={(e) => { a.abrirPdf(e.target.files[0]); e.target.value = '' }} disabled={!!lendo} hidden /></label>
            <label className={`btn btn-ghost ${lendo ? 'desabilitado' : ''}`}>CSV padronizado<input type="file" accept=".csv" onChange={(e) => { a.abrirCsv(e.target.files[0]); e.target.value = '' }} disabled={!!lendo} aria-label="Arquivo CSV da fatura" hidden /></label>
          </div>
          <div className="cad-sub" style={{ marginTop: 10 }}>Colunas do CSV: data, descricao, valor, categoria, parcela_atual, parcela_total, cartao, observacao. O PDF é lido por IA (limite de uns 3 MB).</div>
        </div>
      )}

      {lendo && <div className="alert alert-blue" role="status"><span className="imp-spinner" aria-hidden="true" /> {lendo}</div>}
      {erro && <div className="alert alert-red" role="alert">{erro}</div>}

      {arquivo && !lendo && (
        <>
          <div className="card imp-resumo-leitura">
            <div className="imp-arquivo-nome"><b>{arquivo.nome}</b> <span className="badge badge-gray">{arquivo.origem === 'pdf' ? 'PDF lido por IA' : 'CSV'}</span> <button type="button" className="link-btn" onClick={async () => await confirmar('Trocar de arquivo? As decisões desta importação serão descartadas.') && a.descartar()}>trocar arquivo</button></div>
            <div className="kpi-faixa">
              <div className="kpi"><div className="kpi-rotulo">Lançamentos</div><div className="kpi-valor">{linhas.length}</div></div>
              <div className="kpi"><div className="kpi-rotulo">Total extraído</div><div className="kpi-valor mono">{fmt(soma)}</div><div className="kpi-sub">compras − créditos + encargos</div></div>
              <div className="kpi"><div className="kpi-rotulo">Total do banco</div><div className="kpi-valor mono">{arquivo.totalBanco != null ? fmt(arquivo.totalBanco) : '—'}</div><div className="kpi-sub">{difBanco == null ? 'não informado' : Math.abs(difBanco) <= 0.05 ? '✓ confere com o extraído' : `extraído ${difBanco > 0 ? 'acima' : 'abaixo'} em ${fmt(Math.abs(difBanco))}`}</div></div>
            </div>
            {arquivo.cartoesNoArquivo > 1 && <div className="alert alert-amber" style={{ marginBottom: 0 }}>Este arquivo tem lançamentos de mais de um cartão. O assistente confere um cartão por vez: todas as linhas serão tratadas como do cartão escolhido abaixo.</div>}
            {arquivo.origem === 'pdf' && (difBanco != null && Math.abs(difBanco) > 0.05 || arquivo.descartadas > 0) && (
              <div className="alert alert-amber" style={{ marginBottom: 0 }}>
                <b>Confira esta leitura.</b>
                {difBanco != null && Math.abs(difBanco) > 0.05 && <div>A soma das linhas lidas difere do total da fatura em {fmt(Math.abs(difBanco))}: pode haver encargo, crédito ou uma linha que a leitura não pegou.</div>}
                {arquivo.descartadas > 0 && <div>{arquivo.descartadas} linha{arquivo.descartadas > 1 ? 's' : ''} sem data ou valor válido ficou{arquivo.descartadas > 1 ? 'ram' : ''} de fora.</div>}
              </div>
            )}
          </div>

          <div className="card imp-config">
            <div className="form-row cols3">
              <div className="form-group"><label>Cartão desta fatura</label>
                <select value={cartaoId} onChange={(e) => a.definirCartao(e.target.value)}><option value="">Escolha…</option>{cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
              </div>
              <div className="form-group"><label>Mês da fatura</label><input type="month" value={mesFatura} onChange={(e) => e.target.value && a.definirMes(e.target.value)} /></div>
              <div className="form-group"><label>Total da fatura (banco) <span className="cad-sub">opcional</span></label><input inputMode="decimal" value={totalTexto || (arquivo.totalBanco != null ? String(arquivo.totalBanco).replace('.', ',') : '')} onChange={(e) => aoDigitarTotal(e.target.value)} placeholder="Ex.: 3.250,90" /></div>
            </div>
            <div className="form-group" style={{ maxWidth: 380, marginBottom: 0 }}><label>Valor das compras parceladas no arquivo</label>
              <select value={modoValor} onChange={(e) => a.definirModo(e.target.value)}><option value="parcela">É o valor da parcela (padrão de fatura)</option><option value="total">É o valor total da compra</option></select>
            </div>
            <div className="cad-sub" style={{ marginTop: 8 }}>Identificamos o cartão e o mês pelo arquivo; corrija se precisar. Informar o total do banco deixa a conciliação mais confiável.</div>
          </div>
          <div className="imp-navegacao"><span /><button type="button" className="btn btn-primary" disabled={!pronto} onClick={() => a.irPara(2)}>Analisar lançamentos →</button></div>
        </>
      )}
    </div>
  )
}

// ============ 2. Analisar ============
export function EtapaAnalise({ a, aoAbrirGrupo }) {
  const recorrentesNovas = (a.analise?.grupos.novas || []).filter((l) => a.recorrenciaDe?.(l))
  const { analise, linhas } = a
  if (!analise) return <div className="alert alert-amber">Escolha o cartão e o mês na etapa anterior.</div>
  const c = analise.contadores
  const g = analise.grupos
  const v = (ls) => ls.reduce((t, l) => t + valorParcelaLinha(l, a.modoValor), 0)
  const resumo = resumirAnalise(linhas.filter((l) => l.cartao_id === a.cartaoId))
  const Cartao = ({ rotulo, n, valor, grupo, cor, sub }) => (
    <button type="button" className={`imp-resumo ${cor}`} onClick={() => aoAbrirGrupo(grupo)} disabled={n === 0}>
      <span className="imp-resumo-n">{n}</span><span className="imp-resumo-rotulo">{rotulo}</span>
      <span className="cad-sub mono">{valor != null ? fmt(valor) : sub || ' '}</span>
    </button>
  )
  return (
    <div className="imp-etapa">
      <p className="imp-lead"><b>{c.identificadas} lançamentos identificados</b> em {mesLabel(a.mesFatura)}. {c.pendencias === 0 ? 'Nada pendente.' : `${c.pendencias} ponto${c.pendencias === 1 ? '' : 's'} para você olhar.`}</p>
      {resumo.pareceJaImportado && c.novas === 0 && <div className="alert alert-amber"><b>Esta fatura parece já ter sido importada:</b> quase tudo já está lançado e nada novo sobrou. Se alguma linha for mesmo outra compra, abra e marque.</div>}
      <div className="imp-resumos">
        <Cartao rotulo="Já registradas" n={c.registradas} valor={v(g.registradas)} grupo="registradas" cor="ok" />
        <Cartao rotulo="Novas" n={c.novas} valor={v(g.novas)} grupo="novas" cor="novo" />
        <Cartao rotulo="Precisam de revisão" n={c.revisao} valor={v(g.revisao)} grupo="revisao" cor={c.revisao ? 'atencao' : 'ok'} />
        <Cartao rotulo="Só no aplicativo" n={c.divergenciasApp} valor={g.divergenciasApp.reduce((t, d) => t + Number(d.valor || 0), 0)} grupo="app" cor={c.divergenciasApp ? 'atencao' : 'ok'} sub="lançadas, fora da fatura" />
      </div>
      {c.ignoradas > 0 && <div className="cad-sub">{c.ignoradas} linha{c.ignoradas > 1 ? 's' : ''} de pagamento da fatura anterior ficou{c.ignoradas > 1 ? 'ram' : ''} de fora do total.</div>}
      {recorrentesNovas.length > 0 && (
        <div className="alert alert-blue imp-aviso-recorrente" role="status">
          <b>🔁 {recorrentesNovas.length} {recorrentesNovas.length === 1 ? 'cobrança parece' : 'cobranças parecem'} recorrente{recorrentesNovas.length === 1 ? '' : 's'}:</b> {recorrentesNovas.slice(0, 4).map((l) => l.identificacao?.trim() || l.descricao).join(', ')}{recorrentesNovas.length > 4 ? '…' : ''}.
          <div style={{ fontSize: 13, marginTop: 2 }}>Assinaturas e mensalidades podem virar <b>conta fixa</b> (de valor variável, se o preço muda). Nada é cadastrado antes de você confirmar a importação.</div>
          <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => aoAbrirGrupo('novas')}>Escolher quais cadastrar</button>
        </div>
      )}
      <PainelConciliacao analise={analise} mostrarStatusAtual modo={a.modoValor} aoResolver={a.aoResolver} />
      <div className="imp-navegacao">
        <button type="button" className="btn btn-ghost" onClick={() => a.irPara(1)}>← Voltar</button>
        {c.pendencias === 0 ? <button type="button" className="btn btn-primary" onClick={() => a.irPara(4)}>Tudo certo: ir para confirmar →</button> : <button type="button" className="btn btn-primary" onClick={() => aoAbrirGrupo('revisao')}>Revisar pendências →</button>}
      </div>
    </div>
  )
}

// ============ 3. Revisar ============
// Aba "Só no app": a pessoa escolhe QUALQUER linha nova do arquivo para dizer "é esta compra" (mesmo quando valor, nome e data não batem).
function RelacionarManual({ d, a, linhas, onRelacionar }) {
  const [aberto, setAberto] = useState(false)
  const [linhaId, setLinhaId] = useState('')
  const alvo = Number(d.valor)
  const opcoes = [...linhas].sort((x, y) => Math.abs(valorParcelaLinha(x, a.modoValor) - alvo) - Math.abs(valorParcelaLinha(y, a.modoValor) - alvo) || String(x.data).localeCompare(String(y.data)))
  const escolhida = opcoes.find((l) => String(l._id) === linhaId)
  const idAlvo = d.compra?.id ?? d.fixo?.id
  const nomeC = d.compra ? (d.compra.identificacao || d.compra.descricao) : d.fixo?.nome
  if (!opcoes.length) return null
  return (
    <div className="imp-relacionar">
      {!aberto
        ? <button type="button" className="link-btn" onClick={() => setAberto(true)}>Relacionar com uma linha do arquivo…</button>
        : (
          <div className="imp-par alert alert-blue">
            <label htmlFor={`rel-${idAlvo}`}><b>Qual linha do arquivo é {d.compra ? 'a compra' : 'a conta fixa'} "{nomeC}"?</b> <span className="cad-sub">(as de valor mais próximo aparecem primeiro)</span></label>
            <select id={`rel-${idAlvo}`} value={linhaId} onChange={(e) => setLinhaId(e.target.value)}>
              <option value="">Escolha a linha…</option>
              {opcoes.map((l) => <option key={l._id} value={String(l._id)}>{`${String(l.data).slice(8, 10)}/${String(l.data).slice(5, 7)} · ${l.identificacao?.trim() || l.descricao} · ${fmt(valorParcelaLinha(l, a.modoValor))}`}</option>)}
            </select>
            {escolhida && Math.abs(valorParcelaLinha(escolhida, a.modoValor) - alvo) >= 0.02 && <p className="cad-sub" style={{ margin: 0 }}>O valor da linha ({fmt(valorParcelaLinha(escolhida, a.modoValor))}) é diferente do lançado ({fmt(alvo)}). Vale como a mesma compra e o valor lançado continua como está; corrija em "Editar a compra" se quiser.</p>}
            <div className="imp-acoes">
              <button type="button" className="btn btn-primary btn-sm" disabled={!escolhida} onClick={() => { onRelacionar(escolhida._id); setAberto(false); setLinhaId('') }}>Relacionar</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setAberto(false); setLinhaId('') }}>Cancelar</button>
            </div>
          </div>
        )}
    </div>
  )
}

// Dividir várias linhas novas de uma vez com a mesma pessoa e a mesma regra (ex.: tudo do mercado, metade para a Mãe).
function DividirVarias({ a, marcadas, aoConcluir }) {
  const [pessoa, setPessoa] = useState('')
  const [tipo, setTipo] = useState('percentual')
  const [valor, setValor] = useState('')
  const rascunho = { pessoa, tipo, valor }
  const avaliadas = marcadas.map((l) => ({ l, d: divisaoDaLinha({ ...l, dividirCom: rascunho }, a.modoValor) }))
  const validas = avaliadas.filter((x) => x.d)
  const invalidas = avaliadas.length - validas.length
  const temParcelada = marcadas.some((l) => parcelasDaCompraDaLinha(l) > 1)
  const nomes = a.nomesDivisao || []
  const pronto = pessoa.trim() && Number(valor) > 0
  return (
    <div className="card imp-lote-dividir" role="region" aria-label="Dividir as linhas selecionadas">
      <b>Dividir {marcadas.length} {marcadas.length === 1 ? 'linha selecionada' : 'linhas selecionadas'} com outra pessoa</b>
      <div className="dv-nomes">
        {nomes.map((nm) => <button key={nm} type="button" className={`btn btn-sm ${pessoa === nm ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={pessoa === nm} onClick={() => setPessoa(nm)}>{nm}</button>)}
      </div>
      <div className="imp-grade-campos">
        <label>Quem paga a parte<input value={pessoa} onChange={(e) => setPessoa(e.target.value)} placeholder="ex.: Mãe" /></label>
        <label>Como informar
          <select value={tipo} onChange={(e) => { setTipo(e.target.value); setValor('') }}>
            <option value="percentual">Em porcentagem de cada compra</option>
            {temParcelada && <option value="parcela">Em reais por parcela</option>}
            <option value="total">Em reais (total de cada compra)</option>
          </select>
        </label>
        <label>{tipo === 'percentual' ? 'Porcentagem (%)' : tipo === 'parcela' ? 'Valor dela por parcela (R$)' : 'Valor dela (R$)'}
          <CampoDinheiro value={valor} onChange={setValor} prefixo={tipo === 'percentual' ? null : 'R$'} placeholder={tipo === 'percentual' ? '50' : '0,00'} aria-label="Valor da divisão" />
        </label>
      </div>
      <div className="imp-acoes">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setTipo('percentual'); setValor('50') }}>Metade (50%)</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setTipo('percentual'); setValor('100') }}>Tudo dela (100%)</button>
      </div>
      {pronto && (
        <p className="cad-sub" style={{ margin: 0 }} role="status">
          {pessoa} paga <b>{fmt(validas.reduce((t, x) => t + x.d.parte, 0))}</b> no total de {fmt(validas.reduce((t, x) => t + x.d.total, 0))}.
          {invalidas > 0 && <span style={{ color: 'var(--cor-aviso)' }}> {invalidas} {invalidas === 1 ? 'linha não pode' : 'linhas não podem'} receber essa divisão (valor maior que a compra ou a própria pessoa é a dona) e {invalidas === 1 ? 'será ignorada' : 'serão ignoradas'}.</span>}
        </p>
      )}
      <div className="imp-acoes">
        <button type="button" className="btn btn-primary btn-sm" disabled={!pronto || !validas.length} onClick={() => { a.dividirVarias(validas.map((x) => x.l._id), rascunho); aoConcluir(`Divisão aplicada a ${validas.length} ${validas.length === 1 ? 'linha' : 'linhas'}.`) }}>Aplicar a {validas.length} {validas.length === 1 ? 'linha' : 'linhas'}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { const ids = marcadas.filter((l) => l.dividirCom).map((l) => l._id); a.dividirVarias(ids, null); aoConcluir(ids.length ? `Divisão tirada de ${ids.length} ${ids.length === 1 ? 'linha' : 'linhas'}.` : 'Nenhuma das selecionadas tinha divisão.') }}>Tirar a divisão das selecionadas</button>
      </div>
    </div>
  )
}

// Quanto cada pessoa paga desta fatura (divisões marcadas até agora) e quanto fica com você.
function ResumoDivisoes({ a }) {
  const r = resumoPorPessoa(a.divisoesAGravar || [])
  if (!r.qtd) return null
  const totalFatura = (a.analise?.grupos.novas || []).filter((l) => l.selecionada).reduce((t, l) => t + totalDaCompraDaLinha(l, a.modoValor), 0)
  return (
    <div className="imp-resumo-divisoes" role="region" aria-label="Resumo das divisões desta fatura">
      <span className="imp-rd-titulo">👥 Divisões desta fatura</span>
      {r.lista.map((x) => <span key={x.pessoa} className="imp-rd-chip"><b>{x.pessoa}</b> <span className="mono">{fmt(x.parte)}</span> <small>{x.qtd} {x.qtd === 1 ? 'compra' : 'compras'}</small></span>)}
      <span className="imp-rd-voce">Você fica com <b className="mono">{fmt(Math.max(0, totalFatura - r.totalOutros))}</b> das compras novas ({fmt(totalFatura)})</span>
    </div>
  )
}

export function EtapaRevisar({ a, filtroInicial, abrirCompra }) {
  const { analise } = a
  const [filtro, setFiltro] = useState(filtroInicial || (analise?.contadores.revisao ? 'revisao' : 'novas'))
  // Linhas que estavam em revisão e foram resolvidas aqui continuam visíveis (marcadas como prontas) até sair da tela:
  // sumir de repente dava a impressão de que a compra tinha sido lançada. Nada é gravado antes de "Confirmar importação".
  const [resolvidas, setResolvidas] = useState(() => new Set((analise?.grupos.revisao || []).map((l) => l._id)))
  useEffect(() => {
    const ids = analise?.grupos.revisao.map((l) => l._id) || []
    if (ids.some((id) => !resolvidas.has(id))) setResolvidas((r) => new Set([...r, ...ids]))
  }, [analise, resolvidas])
  const [modoSel, setModoSel] = useState(false)
  const [sel, setSel] = useState(() => new Set())
  const [avisoLote, setAvisoLote] = useState('')
  const lista = useMemo(() => {
    if (!analise) return []
    const g = analise.grupos
    if (filtro === 'revisao') {
      const todas = [...g.revisao, ...g.novas, ...g.registradas].filter((l) => resolvidas.has(l._id))
      const ordem = new Map(a.linhas.map((l, i) => [l._id, i]))
      return todas.sort((x, y) => ordem.get(x._id) - ordem.get(y._id))
    }
    return { novas: g.novas, registradas: g.registradas, ignoradas: g.ignoradas, app: [] }[filtro] || []
  }, [analise, filtro, resolvidas, a.linhas])
  if (!analise) return null
  const c = analise.contadores
  const pills = [['revisao', `Revisão (${c.revisao})`], ['novas', `Novas (${c.novas})`], ['registradas', `Registradas (${c.registradas})`], ['app', `Só no app (${c.divergenciasApp})`], ...(c.ignoradas ? [['ignoradas', `Ignoradas (${c.ignoradas})`]] : [])]
  const acoes = { ultimaDivisao: a.ultimaDivisao, atualizarLinha: a.atualizarLinha, decidir: a.decidir, escolherParcelamento: a.escolherParcelamento, mudarCategoria: a.mudarCategoria, recorrenciaDe: a.recorrenciaDe, alternarFixo: a.alternarFixo, fixoMarcado: (id) => a.fixosMarcados.has(id) }
  return (
    <div className="imp-etapa">
      <PainelConciliacao analise={analise} modo={a.modoValor} aoResolver={a.aoResolver} />
      <LinhaManual a={a} valorSugerido={analise.painel.totalBanco != null && analise.painel.totalExtraido < analise.painel.totalBanco - 0.1 ? Math.round((analise.painel.totalBanco - analise.painel.totalExtraido) * 100) / 100 : null} aoAdicionar={() => setFiltro('novas')} />
      <ResumoDivisoes a={a} />
      <div className="imp-filtros" role="group" aria-label="Grupos de lançamentos">
        {pills.map(([k, rot]) => <button key={k} type="button" className={`btn btn-sm ${filtro === k ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{rot}</button>)}
      </div>

      {filtro === 'novas' && a.divisoesOk && lista.length > 1 && (
        <div className="imp-lote-barra">
          <button type="button" className={`btn btn-sm ${modoSel ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={modoSel} onClick={() => { setModoSel((v) => !v); setSel(new Set()); setAvisoLote('') }}>{modoSel ? 'Sair da seleção' : 'Selecionar várias para dividir'}</button>
          {modoSel && <>
            <button type="button" className="link-btn" onClick={() => setSel(new Set(lista.map((l) => l._id)))}>Todas</button>
            <button type="button" className="link-btn" onClick={() => setSel(new Set())}>Limpar</button>
            <span className="cad-sub">{sel.size} {sel.size === 1 ? 'selecionada' : 'selecionadas'}</span>
          </>}
        </div>
      )}
      {filtro === 'novas' && modoSel && sel.size > 0 && <DividirVarias a={a} marcadas={lista.filter((l) => sel.has(l._id))} aoConcluir={(msg) => { setAvisoLote(msg); setSel(new Set()) }} />}
      {avisoLote && <div className="alert alert-green" role="status">{avisoLote}</div>}
      {filtro === 'revisao' && c.revisao === 0 && <div className="card"><div className="empty" style={{ padding: 14 }}>Nenhuma pendência de revisão. ✓{lista.length > 0 && ' As linhas que você resolveu continuam aqui até confirmar.'}</div></div>}
      {filtro === 'revisao' && lista.length > 0 && <p className="cad-sub">Nada é gravado agora: as compras só entram quando você confirmar a importação, no último passo.</p>}
      {filtro === 'app' ? (
        analise.grupos.divergenciasApp.length === 0 ? <div className="card"><div className="empty" style={{ padding: 14 }}>Tudo o que está lançado neste cartão e mês aparece na fatura. ✓</div></div> : (
          <>
            <div className="alert alert-blue imp-so-app-explica">
              <b>O que é esta aba?</b>
              <div style={{ fontSize: 13, marginTop: 4 }}>São compras que <b>já estão lançadas no app</b> neste cartão e mês, mas que <b>não aparecem no arquivo</b> da fatura. Elas entram na soma do app e podem explicar a diferença com o banco. Quando o app acha uma linha do arquivo com o mesmo valor e data próxima, ele sugere "pode ser a mesma compra" (com outro nome) e você confirma. Nada é alterado sem você pedir.</div>
              <div style={{ fontSize: 13, marginTop: 6 }}>O que costuma ser: compra de <b>outra fatura</b> (o fechamento cai em outro mês), <b>valor lançado errado</b>, compra de <b>outro cartão</b>, ou algo que o banco ainda não mostrou. Abra a compra para corrigir o mês da fatura, o cartão ou o valor, ou exclua se ela foi lançada por engano (dá para desfazer logo depois).</div>
            </div>
            {analise.grupos.divergenciasApp.map((d, i) => (
              <article key={d.compra?.id || d.fixo?.id || i} className="imp-linha so-app">
                <div className="imp-linha-topo static">
                  <span className="imp-data">{d.compra ? String(d.compra.data_compra).slice(8, 10) + '/' + String(d.compra.data_compra).slice(5, 7) : 'fixa'}</span>
                  <span className="imp-nome"><b>{d.compra ? (d.compra.identificacao || d.compra.descricao) : d.fixo.nome}</b><small>{d.compra ? `${d.compra.categoria}${d.compra.subcategoria ? ` › ${d.compra.subcategoria}` : ''}${d.compra.pessoa ? ` · ${d.compra.pessoa}` : ''}${Number(d.compra.parcelas) > 1 ? ` · parcela ${d.parcela}/${d.de}` : ''}` : 'conta fixa neste cartão'}</small></span>
                  <span className="imp-valor mono">{fmt(d.valor)}</span>
                </div>
                {d.compra && <div className="imp-linha-meta"><span className="imp-selos">{d.compra.pessoa && <span className={`badge badge-${corPessoa(a.pessoas, d.compra.pessoa)}`} title="Pessoa do lançamento">{d.compra.pessoa}</span>}<span className="cad-sub">Lançada no app, fora do arquivo</span></span><span className="imp-linha-botoes"><button type="button" className="btn btn-ghost btn-sm" onClick={() => abrirCompra(d.compra)}>Editar a compra</button><button type="button" className="btn btn-danger btn-sm" onClick={() => a.excluirCompra(d.compra)} aria-label={`Excluir a compra ${d.compra.identificacao || d.compra.descricao}`}>Excluir</button></span></div>}
                {(d.paresPossiveis || []).filter((p) => !a.paresDispensados?.has(`${d.compra?.id ?? d.fixo?.id}|${p.linhaId}`)).map((p) => (
                  <div key={p.linhaId} className="imp-par alert alert-blue">
                    <div><b>Pode ser {d.compra ? 'a mesma compra' : 'esta conta fixa'}</b> que esta linha do arquivo, com outro nome: <b>{p.nome}</b>{p.descricaoOriginal && p.descricaoOriginal !== p.nome ? <span className="cad-sub"> ({p.descricaoOriginal})</span> : null} · <span className="mono">{fmt(p.valor)}</span> · {p.data ? p.data.slice(8, 10) + '/' + p.data.slice(5, 7) : ''}
                      <span className="cad-sub"> — {p.dias == null ? (d.compra ? 'mesma parcela e mesmo valor' : 'mesmo valor') : p.dias === 0 ? 'mesmo valor e mesmo dia' : `mesmo valor, ${p.dias} dia${p.dias === 1 ? '' : 's'} de diferença`}</span></div>
                    <div className="imp-acoes">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => (d.compra ? a.vincularLinha(p.linhaId, d.compra.id) : a.vincularLinhaFixo(p.linhaId, d.fixo.id))} title={d.compra ? 'A linha do arquivo passa a valer como esta compra: não cria outra e ela sai desta aba' : 'A linha do arquivo passa a valer como esta conta fixa: não cria compra e ela sai desta aba'}>{d.compra ? 'É a mesma compra' : 'É esta conta fixa'}</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => a.dispensarPar(d.compra?.id ?? d.fixo?.id, p.linhaId)} title="São compras diferentes: esconde esta sugestão">É outra compra</button>
                    </div>
                  </div>
                ))}
                {d.compra && <RelacionarManual d={d} a={a} linhas={analise.grupos.novas} onRelacionar={(linhaId) => a.vincularLinha(linhaId, d.compra.id)} />}
                {!d.compra && d.fixo && <RelacionarManual d={d} a={a} linhas={analise.grupos.novas} onRelacionar={(linhaId) => a.vincularLinhaFixo(linhaId, d.fixo.id)} />}
              </article>
            ))}
          </>
        )
      ) : (
        lista.map((l) => (
          <div key={l._id} className={modoSel && filtro === 'novas' ? 'imp-sel-linha' : undefined}>
            {modoSel && filtro === 'novas' && <label className="imp-sel-check"><input type="checkbox" checked={sel.has(l._id)} onChange={(e) => setSel((s0) => { const n = new Set(s0); if (e.target.checked) n.add(l._id); else n.delete(l._id); return n })} aria-label={`Selecionar ${l.identificacao?.trim() || l.descricao}`} /></label>}
          <CartaoLinha l={l} aberto={l.grupo === 'revisao'} valorLinha={valorParcelaLinha(l, a.modoValor)} mesFatura={a.mesFatura} cartaoId={a.cartaoId} cartoes={a.cartoes} fechamentos={a.fechamentos} categorias={a.categorias} pessoas={a.pessoas} bancoV2={a.bancoV2 !== false} modoValor={a.modoValor} acoes={acoes} nomesDivisao={a.nomesDivisao} divisoesOk={!!a.divisoesOk} />
          </div>
        ))
      )}
      <div className="imp-navegacao"><button type="button" className="btn btn-ghost" onClick={() => a.irPara(2)}>← Voltar</button><button type="button" className="btn btn-primary" onClick={() => a.irPara(4)}>Continuar para confirmar →</button></div>
    </div>
  )
}

// Lista recolhível de itens em aberto (nome, data, valor e motivo), com a soma no título.
function ListaAberta({ titulo, itens, total }) {
  if (!itens.length) return null
  return (
    <details className="imp-aberta" open={itens.length <= 8}>
      <summary><b>{titulo}</b> <span className="mono">{fmt(total)}</span></summary>
      <ul className="imp-lista">
        {itens.map((i) => (
          <li key={i.id}>{i.data && <span className="cad-sub">{String(i.data).slice(8, 10)}/{String(i.data).slice(5, 7)} · </span>}{i.nome} <span className="cad-sub">· {i.motivo}</span> <span className="mono">{fmt(i.valor)}</span></li>
        ))}
      </ul>
    </details>
  )
}

// ============ 4. Confirmar ============
// Compras novas que serão gravadas: dá para trocar a categoria aqui mesmo, sem voltar para a revisão.
function ItensACriar({ itens, a }) {
  const [todas, setTodas] = useState(false)
  const [editando, setEditando] = useState(null)
  const visiveis = todas ? itens : itens.slice(0, 6)
  return (
    <>
      <ul className="imp-lista imp-lista-editavel">
        {visiveis.map((i) => {
          const subs = a.categorias.find((c) => c.nome === i.categoria)?.subcategorias || []
          const aberto = editando === i.id
          return (
            <li key={i.id}>
              <span>{i.nome}</span>
              <button type="button" className="imp-cat-btn" aria-expanded={aberto} aria-label={`Categoria de ${i.nome}: ${i.categoria || 'sem categoria'}. Trocar`} onClick={() => setEditando(aberto ? null : i.id)}>
                {i.categoria ? `${i.categoria}${i.subcategoria ? ` › ${i.subcategoria}` : ''}` : 'sem categoria'} ✎
              </button>
              <span className="mono">{fmt(i.valor)}</span>
              {aberto && (
                <div className="imp-cat-edicao">
                  <label>Categoria<select value={i.categoria || ''} onChange={(e) => a.mudarCategoria(i.id, e.target.value)}><option value="">Selecione…</option>{a.categorias.map((c) => <option key={c.id}>{c.nome}</option>)}</select></label>
                  <label>Subcategoria<select value={i.subcategoria || ''} disabled={!i.categoria} onChange={(e) => a.atualizarLinha(i.id, { subcategoria: e.target.value, sugerida: false })}><option value="">{subs.length ? 'Escolha…' : '—'}</option>{subs.map((sb) => <option key={sb}>{sb}</option>)}</select></label>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditando(null)}>Pronto</button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {itens.length > 6 && <button type="button" className="link-btn" onClick={() => setTodas((v) => !v)}>{todas ? 'Mostrar só as 6 primeiras' : `Ver todas as ${itens.length} compras`}</button>}
    </>
  )
}

export function EtapaConfirmar({ a }) {
  const { plano, analise } = a
  if (!plano || !analise) return null
  const { gravar, emAberto, previa } = { gravar: plano.previa.gravar, emAberto: plano.previa.emAberto, previa: plano.previa }
  const [corConc, rotConc] = { conciliada: ['badge-green', 'Fatura conciliada'], parcial: ['badge-amber', 'Conciliação parcial'], pendente: ['badge-gray', 'Conciliação pendente'] }[previa.statusProjetado]
  const nAberto = emAberto.revisao + emAberto.divergenciasApp + emAberto.deixadasDeFora
  const det = detalheDiferenca(analise, a.modoValor)
  return (
    <div className="imp-etapa">
      <PainelConciliacao analise={analise} modo={a.modoValor} aoResolver={a.aoResolver} />
      {det.possiveisDuplicadas.length > 0 && (
        <div className="alert alert-amber imp-duplicidade" role="alert">
          <b>Atenção: {det.possiveisDuplicadas.length === 1 ? 'esta compra nova parece' : `${det.possiveisDuplicadas.length} compras novas parecem`} já lançada{det.possiveisDuplicadas.length === 1 ? '' : 's'} no app.</b>
          <ul className="imp-lista">{det.possiveisDuplicadas.map((d) => <li key={d.id}>{d.nome} <span className="mono">{fmt(d.valor)}</span> <span className="cad-sub">· no app: "{d.noApp}" em {String(d.noAppData).slice(8, 10)}/{String(d.noAppData).slice(5, 7)}</span></li>)}</ul>
          <div style={{ fontSize: 13 }}>Mesmo valor e data próxima. Se for a mesma compra, volte e marque como já lançada para não duplicar.</div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => a.irPara(3)} style={{ marginTop: 6 }}>Voltar e conferir</button>
        </div>
      )}
      <div className="imp-confirmar-grade">
        <section className="card imp-gravar">
          <h3>Será gravado</h3>
          {!previa.temAlgoParaGravar && !(a.ajustesCompras?.length > 0) && <p className="cad-sub">{a.conciliando ? 'Nada a gravar: ao confirmar, só o estado da conciliação é atualizado.' : 'Nada a gravar com as decisões atuais. Suas decisões ficam salvas como rascunho.'}</p>}
          {gravar.criar.qtd > 0 && (
            <div><b>{gravar.criar.qtd} nova{gravar.criar.qtd === 1 ? '' : 's'} compra{gravar.criar.qtd === 1 ? '' : 's'}</b> · {fmt(gravar.criar.valor)}
              <ItensACriar itens={gravar.criar.itens} a={a} />
            </div>
          )}
          {gravar.parcelamentos.length > 0 && (
            <div><b>{gravar.parcelamentos.length} parcelamento{gravar.parcelamentos.length === 1 ? '' : 's'} reconstruído{gravar.parcelamentos.length === 1 ? '' : 's'}</b>
              <ul className="imp-lista">{gravar.parcelamentos.map((p, i) => <li key={i}>{p.opcao === 'so_esta' ? <>{p.descricao}: parcela {p.parcelaAtual}/{p.total} · <b>só esta parcela</b> ({fmt(p.valorParcela)} em {mesLabel(a.mesFatura)}), sem mexer nos meses passados</> : <>{p.descricao}: parcela {p.parcelaAtual}/{p.total} · cria {p.total} parcelas de {mesLabel(p.primeiraParcela)} a {mesLabel(p.ultimaParcela)} ({p.anteriores} no passado, {p.restantes} daqui para frente) <span className="cad-sub">· data estimada</span>{p.mesesFechados.length > 0 && <span className="imp-erro"> · altera mês fechado: {p.mesesFechados.map(mesLabel).join(', ')}</span>}</>}</li>)}</ul>
            </div>
          )}
          {gravar.atualizar.length > 0 && (
            <div><b>{gravar.atualizar.length} valor{gravar.atualizar.length === 1 ? '' : 'es'} atualizado{gravar.atualizar.length === 1 ? '' : 's'}</b>
              <ul className="imp-lista">{gravar.atualizar.map((u) => <li key={u.compra_id}>{u.descricao}: {fmt(u.valor_anterior)} → <b>{fmt(u.valor_total)}</b>{u.dividida && <span className="imp-erro"> (compra dividida: não será alterada; edite em Compras)</span>}</li>)}</ul>
            </div>
          )}
          {gravar.mover.length > 0 && (
            <div><b>{gravar.mover.length} compra{gravar.mover.length === 1 ? '' : 's'} movida{gravar.mover.length === 1 ? '' : 's'} para esta fatura</b>
              <ul className="imp-lista">{gravar.mover.map((m) => <li key={m.compra_id}>{m.descricao}: {m.fatura_mes_anterior ? mesLabel(m.fatura_mes_anterior) : 'fatura automática'} → {mesLabel(m.fatura_mes)} <span className="mono">{fmt(m.valor)}</span></li>)}</ul>
            </div>
          )}
          {a.divisoesAGravar?.length > 0 && (
            <div><b>{a.divisoesAGravar.length} divis{a.divisoesAGravar.length === 1 ? 'ão' : 'ões'} com outras pessoas, depois da importação</b>
              <div className="cad-sub">{resumoPorPessoa(a.divisoesAGravar).lista.map((x) => `${x.pessoa} ${fmt(x.parte)} (${x.qtd})`).join(' · ')}</div>
              <ul className="imp-lista">{a.divisoesAGravar.map((x) => <li key={x.linhaId}>{x.nome}: <b>{x.pessoa}</b> paga <span className="mono">{fmt(x.parte)}</span> {x.modo === 'percentual' ? <span className="cad-sub">({x.valor}%)</span> : null} · sua parte <span className="mono">{fmt(x.total - x.parte)}</span></li>)}</ul>
              <div className="cad-sub">A fatura e a compra ficam com o valor cheio; a parte da outra pessoa fica "a receber" em Divididos.</div>
            </div>
          )}
          {a.ajustesCompras?.length > 0 && (
            <div><b>Correções em compras já lançadas{previa.temAlgoParaGravar || a.conciliando ? ', depois da importação' : ''}</b>
              <ul className="imp-lista">{a.ajustesCompras.map((x) => (
                <li key={x.linhaId}>{x.nomeAtual}: {x.patch.identificacao !== undefined && <>nome passa a ser <b>{x.patch.identificacao || 'o da descrição do cartão'}</b></>}{x.patch.identificacao !== undefined && (x.patch.categoria || x.patch.pessoa) && ' · '}{x.patch.categoria && <>categoria de {x.antes.categoria || 'sem categoria'}{x.antes.subcategoria ? ` › ${x.antes.subcategoria}` : ''} para <b>{x.patch.categoria}{x.patch.subcategoria ? ` › ${x.patch.subcategoria}` : ''}</b></>}{x.patch.categoria && x.patch.pessoa && ' · '}{x.patch.pessoa && <>de quem é: {x.antes.pessoa || 'sem pessoa'} para <b>{x.patch.pessoa}</b></>}</li>
              ))}</ul>
            </div>
          )}
          {a.efeitosFixos?.length > 0 && (
            <div><b>Ajustes em contas fixas, depois da importação</b>
              <ul className="imp-lista">{a.efeitosFixos.map((e, i) => (
                <li key={i}>{e.nome}: {e.tipo === 'valor' ? <>valor de {mesLabel(e.mes)} de {fmt(e.antes)} para <b>{fmt(e.valor)}</b></> : e.tipo === 'cartao' ? <>passa a ser cobrada <b>no cartão desta fatura</b> (vale para todos os meses)</> : <span className="imp-erro">o valor da conta fixa é fixo ({fmt(e.antes)}): se o preço mudou para {fmt(e.valor)}, atualize em Contas fixas</span>}</li>
              ))}</ul>
            </div>
          )}
          {a.fixosAPlanejar?.length > 0 && (
            <div><b>{a.fixosAPlanejar.length} conta{a.fixosAPlanejar.length === 1 ? '' : 's'} fixa{a.fixosAPlanejar.length === 1 ? '' : 's'} a cadastrar depois da importação</b>
              <ul className="imp-lista">{a.fixosAPlanejar.map((f) => <li key={f.id}>{f.nome} <span className="mono">{fmt(f.valor)}</span> <span className="cad-sub">· {f.variavel ? 'valor variável' : 'valor fixo'} · a partir de {mesLabel(f.inicio)}</span></li>)}</ul>
              <div className="cad-sub">Esta cobrança entra como compra normal; a conta fixa só vale a partir do mês seguinte, para não contar duas vezes.</div>
            </div>
          )}
          {gravar.vinculadas > 0 && <div className="cad-sub">{gravar.vinculadas} linha{gravar.vinculadas === 1 ? '' : 's'} vinculada{gravar.vinculadas === 1 ? '' : 's'} a lançamentos existentes (nada é criado).</div>}
        </section>
        <section className="card imp-aberto">
          <h3>Continua em aberto</h3>
          {nAberto === 0 && previa.ignoradas === 0 && <p className="cad-sub">Nenhuma pendência. ✓</p>}
          <ListaAberta titulo={`${det.revisao.length} lançamento${det.revisao.length === 1 ? '' : 's'} para revisar`} itens={det.revisao} total={det.totais.revisao} />
          <ListaAberta titulo={`${det.deixadas.length} linha${det.deixadas.length === 1 ? '' : 's'} nova${det.deixadas.length === 1 ? '' : 's'} deixada${det.deixadas.length === 1 ? '' : 's'} de fora`} itens={det.deixadas} total={det.totais.deixadas} />
          <ListaAberta titulo={`${det.soNoApp.length} lançamento${det.soNoApp.length === 1 ? '' : 's'} no app sem par na fatura`} itens={det.soNoApp} total={det.totais.soNoApp} />
          {previa.ignoradas > 0 && <div className="cad-sub">{previa.ignoradas} pagamento{previa.ignoradas === 1 ? '' : 's'} da fatura anterior ignorado{previa.ignoradas === 1 ? '' : 's'} (não entram no total)</div>}
          {nAberto > 0 && <p className="cad-sub">Divergências não resolvidas <b>não serão corrigidas automaticamente</b>: ficam guardadas para você conferir depois.</p>}
          {nAberto > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => a.irPara(3)}>Resolver na revisão</button>}
        </section>
      </div>
      {Math.abs(det.diferenca) > 0.1 && (
        <section className="card imp-diferenca" aria-label="De onde vem a diferença">
          <h3>De onde vem a diferença de {fmt(Math.abs(det.diferenca))}</h3>
          <p className="cad-sub">O app ficaria {det.diferenca < 0 ? 'abaixo' : 'acima'} {det.baseDiferenca === 'banco' ? 'do total do banco' : 'da soma do arquivo'}. Estas são as partes que pesam:</p>
          <ul className="imp-lista">
            {det.baseDiferenca === 'banco' && Math.abs(det.totais.leitura) > 0.1 && <li>O <b>arquivo</b> traz {fmt(Math.abs(det.totais.leitura))} {det.totais.leitura < 0 ? 'a menos' : 'a mais'} que o total do banco{det.totais.leitura < 0 ? ': pode ter linha que não foi lida (confira o PDF).' : '.'}</li>}
            {det.revisao.length > 0 && <li><b>{det.revisao.length} em revisão</b>: {fmt(det.totais.revisao)}. Se forem compras que faltam, entram na conta quando você as importar.</li>}
            {det.deixadas.length > 0 && <li><b>{det.deixadas.length} deixada{det.deixadas.length === 1 ? '' : 's'} de fora</b>: {fmt(det.totais.deixadas)}.</li>}
            {det.ignoradas.length > 0 && <li><b>{det.ignoradas.length} linha{det.ignoradas.length === 1 ? '' : 's'} ignorada{det.ignoradas.length === 1 ? '' : 's'}</b> por parecer{det.ignoradas.length === 1 ? '' : 'em'} pagamento ou saldo anterior (não entram no total do arquivo):
              <ul className="imp-lista">{det.ignoradas.map((i) => (
                <li key={i.id} className={i.bateComFalta ? 'imp-suspeita' : ''}>{i.data && <span className="cad-sub">{String(i.data).slice(8, 10)}/{String(i.data).slice(5, 7)} · </span>}{i.nome} <span className="mono">{fmt(i.valor)}</span>{i.bateComFalta && <b> · tem exatamente o valor que falta</b>} <button type="button" className="link-btn" onClick={() => { a.atualizarLinha(i.id, { naturezaManual: i.valor < 0 ? 'credito' : 'encargo' }); a.aoResolver('revisao') }}>não é pagamento: contar na fatura</button></li>
              ))}</ul></li>}
            {(a.arquivo?.descartadas || 0) > 0 && <li><b>{a.arquivo.descartadas} linha{a.arquivo.descartadas === 1 ? '' : 's'} descartada{a.arquivo.descartadas === 1 ? '' : 's'} na leitura do PDF</b> por vir{a.arquivo.descartadas === 1 ? '' : 'em'} sem data, descrição ou valor. Confira no PDF.</li>}
            {det.soNoApp.length > 0 && <li><b>{det.soNoApp.length} só no app</b>: {fmt(det.totais.soNoApp)}. Estão somadas no app, mas não na fatura (podem ser de outra fatura).</li>}
          </ul>
          <LinhaManual a={a} valorSugerido={det.baseDiferenca === 'banco' && det.totais.leitura < -0.1 ? Math.abs(det.totais.leitura) : null} aoAdicionar={() => a.aoResolver('novas')} />
          {(det.revisao.length > 0 || det.deixadas.length > 0 || det.soNoApp.length > 0) && <p className="cad-sub">Se tudo em aberto fosse importado e o que está só no app fosse de outra fatura, a diferença seria de cerca de <b className="mono">{fmt(det.seResolvido)}</b>. É uma estimativa para você investigar, não uma garantia.</p>}
        </section>
      )}
      <div className="imp-estados">
        <span>Importação: <span className="badge badge-blue">{a.conciliando ? 'já concluída' : previa.temAlgoParaGravar ? 'será concluída' : a.ajustesCompras?.length ? 'só correções nas compras' : 'nada a gravar'}</span></span>
        <span>Conciliação depois de gravar: <span className={`badge ${corConc}`}>{rotConc}</span></span>
      </div>
      {a.erro && <div className="alert alert-red" role="alert" style={{ whiteSpace: 'pre-line' }}>{a.erro}</div>}
      <div className="imp-navegacao">
        <button type="button" className="btn btn-ghost" onClick={() => a.irPara(3)}>← Voltar</button>
        <button type="button" className="btn btn-primary" disabled={(!previa.temAlgoParaGravar && !a.conciliando && !(a.ajustesCompras?.length > 0)) || a.confirmando} onClick={a.confirmar}>{a.confirmando ? 'Gravando…' : a.conciliando ? 'Confirmar conferência' : 'Confirmar importação'}</button>
      </div>
    </div>
  )
}

// ============ Resultado ============
export function Resultado({ a, aoVerFaturas }) {
  const r = a.resultado
  if (!r) return null
  const aberto = r.pendencias || { revisao: 0, divergenciasApp: 0, deixadasDeFora: 0 }
  const nAberto = aberto.revisao + aberto.divergenciasApp + aberto.deixadasDeFora
  return (
    <div className="imp-etapa">
      <div className={`alert ${r.tipo === 'aviso' ? 'alert-amber' : 'alert-green'}`}>
        <b>{r.tipo === 'ok' ? '✓ ' : ''}{r.titulo}</b>
        <div style={{ fontSize: 13, marginTop: 4 }}>{r.detalhe}</div>
        {r.fixos && <div style={{ fontSize: 13, marginTop: 6 }}>🔁 {r.fixos}</div>}
        {r.divisoes && <div style={{ fontSize: 13, marginTop: 6 }}>👥 {r.divisoes}</div>}
        {r.comprasAjuste && <div style={{ fontSize: 13, marginTop: 6 }}>✏️ {r.comprasAjuste}</div>}
        {r.fixosAjuste && <div style={{ fontSize: 13, marginTop: 6 }}>🔁 {r.fixosAjuste}</div>}
        {r.aviso && <div style={{ fontSize: 12, marginTop: 6 }}>⚠ {r.aviso}</div>}
      </div>
      {r.r && !r.r.repetida && (
        <div className="card imp-resultado">
          <div className="kpi-faixa">
            <div className="kpi"><div className="kpi-rotulo">Compras criadas</div><div className="kpi-valor">{r.r.criadas ?? 0}</div></div>
            <div className="kpi"><div className="kpi-rotulo">Valores atualizados</div><div className="kpi-valor">{r.r.atualizadas ?? 0}</div></div>
            <div className="kpi"><div className="kpi-rotulo">Movidas de fatura</div><div className="kpi-valor">{r.r.movidas ?? 0}</div></div>
            <div className="kpi"><div className="kpi-rotulo">Pendências abertas</div><div className="kpi-valor" style={{ color: nAberto ? 'var(--amber)' : 'var(--green)' }}>{nAberto}</div></div>
          </div>
          {nAberto > 0 && <p className="cad-sub">As divergências ficaram guardadas neste lote para você conferir depois.</p>}
        </div>
      )}
      <div className="imp-navegacao"><button type="button" className="btn btn-ghost" onClick={a.limpar}>Importar outra fatura</button><button type="button" className="btn btn-primary" onClick={aoVerFaturas}>Ver faturas →</button></div>
    </div>
  )
}
