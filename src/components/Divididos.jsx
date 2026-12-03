import FaltaPreencher from './ui/FaltaPreencher'
import { useEffect, useState } from 'react'
import { compilar } from '../lib/filtro'
import { lerNum } from '../lib/adiamentoPref'
import { CampoBusca, ResumoFiltro } from './FiltroLista'
import { Pilulas } from './NavMes'
import CampoDinheiro from './ui/CampoDinheiro'
import { addMonths, fmt, mesDaFatura, mesLabel, nowYM, tituloCompra } from '../lib/utils'
import { quemCobrar, textoCobranca, linkWhatsapp } from '../lib/cobranca'
import { normalizarTelefone, formatarTelefone } from '../lib/telefone'
import { repassesDoMes, descricaoDoItem, parteTotal, parteDaCompra, parcelasDaParte, parcelasDaDivisao, resumoRepasses, saldoPorPessoa, somaPassaDoValor } from '../lib/divisoes'
import { confirmar, avisar, pedir } from '../lib/dialogos'
import Selo from './ui/Selo'
import Indicador from './ui/Indicador'
import EstadoVazio from './ui/EstadoVazio'
import { Lista, ItemLista } from './ui/Lista'

// Agrupa por pessoa (ordem alfabética), mantendo a ordem original dentro de cada grupo
const porPessoa = (lista, pessoaDe) => {
  const m = new Map()
  for (const x of lista) { const n = pessoaDe(x) || '—'; if (!m.has(n)) m.set(n, []); m.get(n).push(x) }
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
}

const brData = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

function NovaDivisao({ store, onFeito, pessoaInicial = '', aoEscolherPessoa, aoFechar }) {
  const { compras, fixos, divisoes, pessoas, cartoes = [], addDivisao, updateCompra } = store
  const [trocandoDono, setTrocandoDono] = useState(false)
  const [outraPessoa, setOutraPessoa] = useState(false) // mostra o campo para digitar um nome novo
  const [outroValor, setOutroValor] = useState(false) // mostra reais/porcentagem em vez dos atalhos
  const [salvou, setSalvou] = useState('') // confirmação depois de salvar
  const [multi, setMulti] = useState(() => new Set()) // várias compras marcadas para dividir com a mesma pessoa
  const [pctM, setPctM] = useState('50')
  const [salvandoM, setSalvandoM] = useState(false)
  const [tipo, setTipo] = useState('compra')
  const [refId, setRefId] = useState('')
  const [pessoa, setPessoa] = useState(pessoaInicial)
  const escolherPessoa = (n) => { setPessoa(n); aoEscolherPessoa?.(nomes.includes(n.trim()) ? n.trim() : '') }
  useEffect(() => { if (pessoaInicial) setPessoa(pessoaInicial) }, [pessoaInicial])
  const [modo, setModo] = useState('valor')
  const [valor, setValor] = useState('')
  const [obs, setObs] = useState('')
  const [busca, setBusca] = useState('')
  const [cartaoF, setCartaoF] = useState('')
  const [mesF, setMesF] = useState('')
  const [pessoaF, setPessoaF] = useState('')
  const [soPendentes, setSoPendentes] = useState(false)
  const [escopo, setEscopo] = useState('todas') // 'todas' | 'algumas' (compra parcelada: quais parcelas ela paga)
  const [parcDe, setParcDe] = useState('1')
  const [parcAte, setParcAte] = useState('')
  const [trocando, setTrocando] = useState(true) // lista de resultados aberta (enquanto nada foi escolhido)
  const nomeCartao = (id) => cartoes.find((c) => c.id === id)?.nome || ''
  const cartaoDe = (c) => cartoes.find((x) => x.id === c.cartao_id) || null

  // tudo que dá para dividir, já com o texto de busca; o limite de 300 acabou: a busca e os filtros acham qualquer compra
  // compra no cartão vale pelo mês da FATURA (é como se olha o cartão); sem cartão, pelo mês da data
  const todos = tipo === 'compra'
    ? compras.map((c) => ({ id: c.id, titulo: tituloCompra(c), valor: Number(c.valor_total), parcelas: Number(c.parcelas) || 1, data: c.data_compra, cartaoId: c.cartao_id || '', mes: cartaoDe(c) ? mesDaFatura(c, cartaoDe(c)) : String(c.data_compra || '').slice(0, 7), extra: [c.categoria, c.pessoa, cartaoDe(c) ? `${nomeCartao(c.cartao_id)} · fatura ${mesLabel(mesDaFatura(c, cartaoDe(c)))}` : nomeCartao(c.cartao_id)].filter(Boolean).join(' · '), texto: [c.descricao, c.identificacao, c.categoria, c.subcategoria, c.pessoa, c.obs, nomeCartao(c.cartao_id)].filter(Boolean).join(' '), base: Number(c.valor_total), pessoa: c.pessoa || '' }))
    : fixos.filter((f) => f.ativo).map((f) => ({ id: f.id, titulo: f.nome, valor: Number(f.valor), parcelas: 1, data: null, cartaoId: f.cartao_id || '', mes: '', extra: [f.categoria, f.cartao_id ? nomeCartao(f.cartao_id) : ''].filter(Boolean).join(' · '), texto: [f.nome, f.categoria, f.subcategoria, nomeCartao(f.cartao_id)].filter(Boolean).join(' '), base: Number(f.valor), pessoa: f.pessoa || '' }))
  const { combina } = compilar(busca)
  const filtrados = todos
    .filter((i) => (!cartaoF || (cartaoF === '_sem' ? !i.cartaoId : i.cartaoId === cartaoF)) && (!mesF || i.mes === mesF) && (!pessoaF || i.pessoa === pessoaF) && (!soPendentes || !divisoes.some((d) => d.tipo === tipo && d.ref_id === i.id)) && combina({ texto: i.texto, valor: [i.valor], data: i.data }))
    .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')) || a.titulo.localeCompare(b.titulo))
  const mesesDisponiveis = [...new Set(todos.map((i) => i.mes).filter(Boolean))].sort().reverse()
  const pessoasDaLista = [...new Set(todos.map((i) => i.pessoa).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const filtroLigado = !!(busca.trim() || cartaoF || mesF || pessoaF || soPendentes)
  const dividido = (id) => divisoes.filter((d) => d.tipo === tipo && d.ref_id === id)

  const item = todos.find((i) => i.id === refId)
  const nomes = [...new Set([...pessoas.map((p) => p.nome), ...divisoes.map((d) => d.pessoa)])].filter(Boolean)
  const nParc = item?.parcelas || 1
  const parcelada = tipo === 'compra' && nParc > 1
  const modoUso = modo === 'parcela' && !parcelada ? 'valor' : modo // "por parcela" só existe em compra parcelada
  const compraSel = tipo === 'compra' && item ? compras.find((c) => c.id === item.id) : null
  // quais parcelas: todas, ou de/até (vazio no banco = todas)
  const parcialPedido = parcelada && escopo === 'algumas'
  const intervalo = parcelasDaDivisao(parcialPedido ? { parcela_de: Number(parcDe) || 1, parcela_ate: Number(parcAte) || nParc } : {}, nParc)
  const parcial = parcialPedido && !intervalo.todas
  const dadosParcelas = parcial ? { parcela_de: intervalo.de, parcela_ate: intervalo.ate } : {}
  const qtdParc = parcelada ? intervalo.qtd : 1
  const v = lerNum(valor)
  // "R$ 30 por parcela" é guardado como o total (30 × nº de parcelas dela): a divisão é sempre proporcional às parcelas
  const vTotal = modoUso === 'parcela' ? Math.round(v * qtdParc * 100) / 100 : v
  const modoGravar = modoUso === 'parcela' ? 'valor' : modoUso
  const novaDiv = { modo: modoGravar, valor: vTotal, ...dadosParcelas }
  const parteDe = (div) => (compraSel ? parteDaCompra(compraSel, div, cartoes) : parteTotal(div, item.base))
  const parte = item && v > 0 ? parteDe(novaDiv) : 0
  const jaDividido = item ? dividido(item.id).reduce((s, d) => s + parteDe(d), 0) : 0
  // não pode passar do valor de nenhuma parcela (compra parcelada) nem do total
  const excede = !!item && v > 0 && (vTotal > item.base + 0.005 && modoGravar === 'valor') || !!item && parte > 0 && (compraSel
    ? parcelasDaParte(compraSel, novaDiv, cartoes).some((p, i) => p.esperado + dividido(item.id).reduce((s, d) => s + (parcelasDaParte(compraSel, d, cartoes)[i]?.esperado || 0), 0) > p.valorParcela + 0.005)
    : jaDividido + parte > item.base + 0.005)
  const valido = item && pessoa.trim() && v > 0 && (modoUso !== 'percentual' || v <= 100) && !excede

  function escolher(id) { setRefId(id); setTrocando(false); setValor(''); setEscopo('todas'); setParcDe('1'); setParcAte('') }
  function trocarTipo(t) { setMulti(new Set()); setTipo(t); setRefId(''); setTrocando(true); setBusca(''); setCartaoF(''); setMesF(''); setPessoaF(''); setSoPendentes(false) }
  // modo várias: mesma porcentagem para todas as marcadas; as que já estourariam o valor ficam de fora
  const marcadas = todos.filter((i) => multi.has(i.id))
  const pM = lerNum(pctM)
  const calcM = (it) => {
    const div = { modo: 'percentual', valor: pM }
    const c = tipo === 'compra' ? compras.find((x) => x.id === it.id) : null
    const part = c ? parteDaCompra(c, div, cartoes) : parteTotal(div, it.base)
    const outras = divisoes.filter((d) => d.tipo === tipo && d.ref_id === it.id)
    const ja = outras.reduce((t, d) => t + (c ? parteDaCompra(c, d, cartoes) : parteTotal(d, it.base)), 0)
    const estoura = c
      ? parcelasDaParte(c, div, cartoes).some((pp, k) => pp.esperado + outras.reduce((t, d) => t + (parcelasDaParte(c, d, cartoes)[k]?.esperado || 0), 0) > pp.valorParcela + 0.005)
      : ja + part > it.base + 0.005
    return { part, estoura }
  }
  const calculadas = marcadas.map((it) => ({ it, ...calcM(it) }))
  const aSalvar = calculadas.filter((x) => !x.estoura)
  const validoM = marcadas.length > 0 && pessoa.trim() && pM > 0 && pM <= 100 && aSalvar.length > 0
  const alternar = (id) => setMulti((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n })
  async function salvarVarias() {
    if (!validoM || salvandoM) return
    setSalvandoM(true)
    let feitas = 0
    for (const x of aSalvar) { const ok = await addDivisao({ tipo, ref_id: x.it.id, pessoa: pessoa.trim(), modo: 'percentual', valor: pM, observacao: obs.trim() || null }); if (ok === false) break; feitas++ }
    setSalvandoM(false)
    const fora = calculadas.length - aSalvar.length
    setSalvou(`✓ ${feitas} ${feitas === 1 ? 'divisão criada' : 'divisões criadas'} com ${pessoa.trim()} (${pM}% de cada).${fora ? ` ${fora} ficou de fora: a soma das partes passaria do valor.` : ''}`)
    setMulti(new Set()); setObs(''); onFeito?.()
  }
  async function salvar() {
    if (!valido) return
    const ok = await addDivisao({ tipo, ref_id: item.id, pessoa: pessoa.trim(), modo: modoGravar, valor: vTotal, ...dadosParcelas, observacao: obs.trim() || null })
    if (ok) { setSalvou(`✓ Dividido com ${pessoa.trim()}: ${fmt(parte)}${tipo === 'fixo' ? ' por mês' : ''} de “${item.titulo}”. Pode dividir outra com ${pessoa.trim()} ou concluir.`); setRefId(''); setTrocando(true); setValor(''); setObs(''); setOutroValor(false); setBusca(''); onFeito?.() }
  }

  return (
    <div className="card" style={{ padding: 16, marginBottom: 20 }}>
      <div className="dv-topo-form">
        <div className="section-label" style={{ margin: 0 }}>Nova divisão</div>
        {aoFechar && <button type="button" className="btn btn-ghost btn-sm" onClick={aoFechar}>{salvou ? 'Concluir' : 'Fechar'}</button>}
      </div>
      {salvou && <div className="alert alert-green" role="status">{salvou}</div>}

      <div className="dv-passo"><span className="dv-num">1</span> Com quem você divide</div>
      <div className="dv-nomes">
        {nomes.map((n) => <button key={n} type="button" className={`btn btn-sm ${pessoa.trim() === n ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={pessoa.trim() === n} onClick={() => { setOutraPessoa(false); setSalvou(''); escolherPessoa(n) }}>{n}</button>)}
        <button type="button" className={`btn btn-sm ${outraPessoa || !nomes.length ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={outraPessoa} onClick={() => { setOutraPessoa(true); escolherPessoa('') }}>+ Outra pessoa</button>
      </div>
      {(outraPessoa || !nomes.length) && (
        <div className="form-group">
          <label htmlFor="dv-pessoa">Nome da pessoa</label>
          <input id="dv-pessoa" value={pessoa} onChange={(e) => escolherPessoa(e.target.value)} placeholder="ex.: Mãe" autoFocus />
        </div>
      )}

      {pessoa.trim() && (() => {
        const dela = divisoes.filter((d) => d.pessoa.trim().toLowerCase() === pessoa.trim().toLowerCase())
        if (!dela.length) return null
        return (
          <details className="dv-ja">
            <summary className="cad-sub">Já dividido com <b>{pessoa.trim()}</b>: {dela.length} {dela.length === 1 ? 'item' : 'itens'} (ver)</summary>
            <ul className="dv-ja-lista">{dela.map((d) => <li key={d.id}>{descricaoDoItem(store, d)} <span className="mono">{d.modo === 'percentual' ? `${Number(d.valor)}%` : fmt(d.valor)}</span></li>)}</ul>
          </details>
        )
      })()}

      <div className="dv-passo"><span className="dv-num">2</span> O que será dividido</div>
      <Pilulas rotulo="Tipo" valor={tipo} onChange={trocarTipo} opcoes={[['compra', 'Uma compra'], ['fixo', 'Uma conta fixa (ex.: convênio)']]} />

      {item && !trocando ? (
        <div className="dv-escolhida">
          <div>
            <b>{item.titulo}</b> <span className="mono">{fmt(item.base)}{tipo === 'fixo' ? ' por mês' : ''}</span>{parcelada && <span className="cad-sub"> · {nParc}× de {fmt(item.base / nParc)}</span>}
            <div className="cad-sub">{[item.data ? brData(item.data) : '', item.extra].filter(Boolean).join(' · ')}</div>
            {dividido(item.id).length > 0 && <div className="cad-sub">Já dividida: {dividido(item.id).map((d) => `${d.pessoa} ${d.modo === 'percentual' ? `${Number(d.valor)}%` : fmt(d.valor)}`).join(' · ')}</div>}
            {tipo === 'compra' && compraSel && (
              <div className="dv-dono" role="group" aria-label="De quem é a compra">
                <span className="cad-sub">De quem é a compra:</span>
                {[...new Set([...pessoas.map((p) => p.nome), compraSel.pessoa].filter(Boolean))].map((nm) => (
                  <button key={nm} type="button" className={`btn btn-sm ${compraSel.pessoa === nm ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={compraSel.pessoa === nm} disabled={trocandoDono}
                    onClick={async () => { if (compraSel.pessoa === nm) return; setTrocandoDono(true); await updateCompra(compraSel.id, { pessoa: nm }); setTrocandoDono(false) }}>{nm}</button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTrocando(true)}>Trocar</button>
        </div>
      ) : (
        <>
          <CampoBusca valor={busca} onChange={setBusca} placeholder={tipo === 'compra' ? 'Buscar compra: nome, valor (149), data (01/08)…' : 'Buscar conta fixa…'} largura={360} />
          <details className="dv-filtros-det" open={!!(cartaoF || mesF || pessoaF || soPendentes)}>
            <summary className="cad-sub">Filtros (cartão, fatura, pessoa…)</summary>
          <div className="dv-filtros">
            {pessoasDaLista.length > 1 && (
              <select value={pessoaF} onChange={(e) => setPessoaF(e.target.value)} aria-label="Filtrar pela pessoa da compra">
                <option value="">Todas as pessoas</option>
                {pessoasDaLista.map((nm) => <option key={nm} value={nm}>{tipo === 'compra' ? 'Lançada como ' : 'De '}{nm} ({todos.filter((i) => i.pessoa === nm).length})</option>)}
              </select>
            )}
            {tipo === 'compra' && (
              <>
                <select value={cartaoF} onChange={(e) => setCartaoF(e.target.value)} aria-label="Filtrar por cartão">
                  <option value="">Todos os cartões</option>
                  {cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  <option value="_sem">Sem cartão (Pix, dinheiro…)</option>
                </select>
                <select value={mesF} onChange={(e) => setMesF(e.target.value)} aria-label="Filtrar por mês da fatura">
                  <option value="">Qualquer fatura</option>
                  {mesesDisponiveis.map((m) => <option key={m} value={m}>Fatura de {mesLabel(m)}</option>)}
                </select>
              </>
            )}
            {tipo === 'fixo' && cartoes.length > 0 && (
              <select value={cartaoF} onChange={(e) => setCartaoF(e.target.value)} aria-label="Filtrar por cartão">
                <option value="">Todos</option>
                {cartoes.map((c) => <option key={c.id} value={c.id}>No cartão {c.nome}</option>)}
                <option value="_sem">Pagas à parte</option>
              </select>
            )}
            {divisoes.some((d) => d.tipo === tipo) && (
              <label className="dv-so-pendentes"><input type="checkbox" checked={soPendentes} onChange={(e) => setSoPendentes(e.target.checked)} /> Esconder as já divididas</label>
            )}
            {filtroLigado && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setBusca(''); setCartaoF(''); setMesF(''); setPessoaF(''); setSoPendentes(false) }}>Limpar</button>}
          </div>
          </details>
          <div className="cad-sub" role="status">{filtrados.length === 0 ? 'Nada encontrado com esses filtros.' : `${filtrados.length} ${tipo === 'compra' ? (filtrados.length === 1 ? 'compra' : 'compras') : (filtrados.length === 1 ? 'conta fixa' : 'contas fixas')}${filtrados.length > (filtroLigado ? 40 : 8) ? (filtroLigado ? ' — mostrando as 40 mais recentes; refine a busca' : ' — mostrando as 8 mais recentes; busque pelo nome ou valor') : ''}`}</div>
          {filtrados.length > 1 && (
            <div className="dv-marcar">
              <span className="cad-sub">Marque as caixinhas para dividir várias de uma vez com {pessoa.trim() || 'a mesma pessoa'}.</span>
              <button type="button" className="link-btn" onClick={() => setMulti(new Set(filtrados.slice(0, filtroLigado ? 40 : 8).map((x) => x.id)))}>marcar todas as listadas</button>
              {multi.size > 0 && <button type="button" className="link-btn" onClick={() => setMulti(new Set())}>limpar marcação</button>}
            </div>
          )}
          <ul className="dv-resultados" aria-label="Resultados">
            {filtrados.slice(0, filtroLigado ? 40 : 8).map((i) => (
              <li key={i.id} className="dv-res-li">
                <label className="dv-chk" title="Marcar para dividir várias de uma vez"><input type="checkbox" checked={multi.has(i.id)} onChange={() => alternar(i.id)} aria-label={`Marcar ${i.titulo}`} /></label>
                <button type="button" className={`dv-res${i.id === refId || multi.has(i.id) ? ' ativo' : ''}`} onClick={() => (multi.size ? alternar(i.id) : escolher(i.id))}>
                  <span className="dv-res-nome"><b>{i.titulo}</b><small>{[i.data ? brData(i.data) : '', i.extra].filter(Boolean).join(' · ')}</small></span>
                  <span className="mono">{fmt(i.base)}</span>
                  {dividido(i.id).length > 0 && <Selo tom="info">já dividida</Selo>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {multi.size > 0 ? (
        <>
          <div className="dv-passo"><span className="dv-num">3</span> Quanto <b>{pessoa.trim() || 'ela'}</b> paga de cada uma</div>
          <p className="cad-sub">{marcadas.length} {marcadas.length === 1 ? 'selecionada' : 'selecionadas'} · total {fmt(marcadas.reduce((t, i) => t + i.base, 0))}. A mesma porcentagem vale para todas.</p>
          <div className="dv-atalhos dv-atalhos-grandes">
            {['50', '100'].map((n) => <button key={n} type="button" className={`btn ${pctM === n ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setPctM(n)}>{n === '100' ? 'Tudo dela (100%)' : 'Metade (50%)'}</button>)}
            <label className="dv-pct-outro">Outra %: <input inputMode="decimal" value={pctM} onChange={(e) => setPctM(e.target.value)} aria-label="Porcentagem" style={{ width: 70 }} /></label>
          </div>
          {pM > 0 && <div className="alert alert-blue">{pessoa.trim() || 'A pessoa'} paga {fmt(aSalvar.reduce((t, x) => t + x.part, 0))} no total ({aSalvar.length} {aSalvar.length === 1 ? 'compra' : 'compras'}).{calculadas.length > aSalvar.length ? ` ${calculadas.length - aSalvar.length} ficará de fora: a soma das partes passaria do valor.` : ''}</div>}
          <button className="btn btn-primary" disabled={!validoM || salvandoM} onClick={salvarVarias}>{salvandoM ? 'Salvando…' : `Dividir ${aSalvar.length} ${aSalvar.length === 1 ? 'compra' : 'compras'} com ${pessoa.trim() || '…'}`}</button>
          {!pessoa.trim() && <span className="cad-sub" style={{ marginLeft: 10 }}>Diga com quem você divide.</span>}
        </>
      ) : !item ? <p className="cad-sub dv-dica">Escolha a compra acima para definir quanto {pessoa.trim() || 'ela'} paga.</p> : (<>
      <div className="dv-passo"><span className="dv-num">3</span> Quanto <b>{pessoa.trim() || 'ela'}</b> paga</div>
      {parcelada && (
        <div className="dv-parcelas">
          <Pilulas rotulo="Quais parcelas" valor={escopo} onChange={setEscopo} opcoes={[['todas', `Todas (1 a ${nParc})`], ['algumas', 'Só algumas parcelas']]} />
          {escopo === 'algumas' && (
            <div className="dv-intervalo">
              <label htmlFor="dv-de">Da parcela</label>
              <select id="dv-de" value={String(intervalo.de)} onChange={(e) => { setParcDe(e.target.value); if (Number(parcAte) && Number(parcAte) < Number(e.target.value)) setParcAte(e.target.value) }}>
                {Array.from({ length: nParc }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}</option>)}
              </select>
              <label htmlFor="dv-ate">até a</label>
              <select id="dv-ate" value={String(intervalo.ate)} onChange={(e) => setParcAte(e.target.value)}>
                {Array.from({ length: nParc - intervalo.de + 1 }, (_, i) => intervalo.de + i).map((n) => <option key={n} value={String(n)}>{n}</option>)}
              </select>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setParcDe(String(Math.min(nParc, Math.max(1, nParc - 2)))); setParcAte('') }} title="Só as 3 últimas parcelas">Só as últimas 3</button>
            </div>
          )}
        </div>
      )}
      <div className="dv-atalhos dv-atalhos-grandes" aria-label="Quanto ela paga">
        <button type="button" className={`btn ${!outroValor && modo === 'percentual' && valor === '50' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setOutroValor(false); setModo('percentual'); setValor('50') }}>Metade (50%)</button>
        <button type="button" className={`btn ${!outroValor && modo === 'percentual' && valor === '100' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setOutroValor(false); setModo('percentual'); setValor('100') }}>Tudo dela (100%)</button>
        {jaDividido > 0 && <button type="button" className="btn btn-ghost" onClick={() => { setOutroValor(false); setModo('valor'); setValor(String(Math.max(0, Math.round((item.base - jaDividido) * 100) / 100))) }}>O que sobra ({fmt(Math.max(0, item.base - jaDividido))})</button>}
        <button type="button" className={`btn ${outroValor ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setOutroValor(true); setModo('valor'); setValor('') }}>Outro valor…</button>
      </div>
      {outroValor && (<>
      <Pilulas rotulo="Como informar" valor={modoUso} onChange={(m) => { setModo(m); setValor('') }} opcoes={[['valor', parcelada ? 'Em reais (total da compra)' : `Em reais${tipo === 'fixo' ? ' (por mês)' : ''}`], ...(parcelada ? [['parcela', 'Em reais por parcela']] : []), ['percentual', 'Em porcentagem']]} />
      <div className="dv-valor-linha">
        <div className="form-group">
          <label htmlFor="dv-valor">{modoUso === 'valor' ? 'Valor (R$)' : modoUso === 'parcela' ? 'Valor por parcela (R$)' : 'Porcentagem (%)'}</label>
          {modoUso !== 'percentual'
            ? <CampoDinheiro id="dv-valor" value={valor} onChange={setValor} />
            : <CampoDinheiro id="dv-valor" value={valor} onChange={setValor} prefixo={null} casas={2} placeholder="50" />}
        </div>
      </div>
      </>)}
      {parcelada && <p className="cad-sub" style={{ margin: '4px 0 8px' }}>Compra em {nParc}× de {fmt(item.base / nParc)}. {parcial ? <>Ela paga só as parcelas <b>{intervalo.de} a {intervalo.ate}</b> ({intervalo.qtd}); nas outras você paga tudo.</> : <>A parte dela é dividida igualmente pelas parcelas.</>} Para ela pagar <b>tudo</b>, use 100%.</p>}
      <details className="dv-obs-det" open={!!obs}>
        <summary className="cad-sub">Adicionar observação</summary>
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label htmlFor="dv-obs">Observação (opcional)</label>
          <input id="dv-obs" value={obs} onChange={(e) => setObs(e.target.value)} />
        </div>
      </details>
      {item && parte > 0 && !excede && (
        <div className="alert alert-blue">
          {pessoa.trim() || 'A pessoa'} paga {fmt(parte)}{tipo === 'fixo' ? ' por mês' : ''}{parcelada ? <> no total (<b>{qtdParc}× de {fmt(parte / qtdParc)}</b>{parcial ? <>, parcelas {intervalo.de} a {intervalo.ate}</> : ''})</> : ''}; a sua parte fica {fmt(item.base - jaDividido - parte)}{tipo === 'fixo' ? ' por mês' : ''}{parcelada ? <> (<b>{parcial ? `nas parcelas ${intervalo.de} a ${intervalo.ate} você paga ${fmt(Math.max(0, item.base / nParc * qtdParc - parte) / qtdParc)} por parcela` : `${nParc}× de ${fmt((item.base - jaDividido - parte) / nParc)}`}</b>)</> : ''}.
        </div>
      )}
      {excede && <div className="alert alert-red">A soma das partes passa do valor total ({fmt(item.base)}). Diminua o valor.</div>}
      <button className="btn btn-primary" disabled={!valido} onClick={salvar}>Salvar divisão</button>
      {!valido && <span className="cad-sub" style={{ marginLeft: 10 }}>{!pessoa.trim() ? 'Diga com quem você divide.' : !(v > 0) ? `Informe quanto ${pessoa.trim()} paga.` : ''}</span>}
      </>)}
    </div>
  )
}

// Editar uma divisão já cadastrada: trocar quem paga (ex.: era a Mãe, na verdade é a Rose), o valor/porcentagem e a observação.
function EditarDivisao({ store, divisao, nomes, aoFechar }) {
  const { compras, fixos, divisoes, cartoes = [], divisoesRepasses = [], updateDivisao } = store
  const [pessoa, setPessoa] = useState(divisao.pessoa)
  const [modo, setModo] = useState(divisao.modo)
  const [valor, setValor] = useState(String(Number(divisao.valor)))
  const [obs, setObs] = useState(divisao.observacao || '')
  const [salvando, setSalvando] = useState(false)
  const item = divisao.tipo === 'compra' ? compras.find((c) => c.id === divisao.ref_id) : fixos.find((x) => x.id === divisao.ref_id)
  const base = item ? Number(divisao.tipo === 'compra' ? item.valor_total : item.valor) : 0
  const nParc = divisao.tipo === 'compra' ? Number(item?.parcelas) || 1 : 1
  const intervalo = parcelasDaDivisao(divisao, nParc)
  const v = lerNum(valor)
  const nova = { ...divisao, pessoa: pessoa.trim(), modo, valor: v }
  const parte = item && v > 0 ? (divisao.tipo === 'compra' ? parteDaCompra(item, nova, cartoes) : parteTotal(nova, base)) : 0
  const outras = divisoes.filter((x) => x.tipo === divisao.tipo && x.ref_id === divisao.ref_id && x.id !== divisao.id)
  const excede = !!item && v > 0 && ((modo === 'valor' && v > base + 0.005) || (parte > 0 && somaPassaDoValor({ cartoes }, item, outras, nova)))
  const jaRecebido = divisoesRepasses.filter((r) => r.divisao_id === divisao.id)
  const valido = item && pessoa.trim() && v > 0 && (modo !== 'percentual' || v <= 100) && !excede
  const mudou = pessoa.trim() !== divisao.pessoa || modo !== divisao.modo || v !== Number(divisao.valor) || (obs.trim() || null) !== (divisao.observacao || null)

  async function salvar() {
    if (!valido || !mudou) return
    setSalvando(true)
    const patch = { pessoa: pessoa.trim(), modo, valor: v, observacao: obs.trim() || null }
    const ok = await updateDivisao(divisao, patch)
    setSalvando(false)
    if (ok !== false) aoFechar()
  }

  return (
    <div className="overlay" onClick={(e) => { if (e.target.className === 'overlay') aoFechar() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Editar divisão">
        <div className="modal-title">Editar divisão</div>
        <p className="cad-sub" style={{ marginTop: 0 }}><b>{descricaoDoItem(store, divisao)}</b> · {fmt(base)}{divisao.tipo === 'fixo' ? ' por mês' : nParc > 1 ? ` em ${nParc}×` : ''}{!intervalo.todas ? ` · vale só para as parcelas ${intervalo.de} a ${intervalo.ate}` : ''}</p>
        <div className="dv-passo">Quem paga a parte</div>
        <div className="dv-nomes">
          {nomes.map((n) => <button key={n} type="button" className={`btn btn-sm ${pessoa.trim() === n ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={pessoa.trim() === n} onClick={() => setPessoa(n)}>{n}</button>)}
        </div>
        <div className="form-group">
          <label htmlFor="ed-pessoa">Nome (ou digite outro)</label>
          <input id="ed-pessoa" value={pessoa} onChange={(e) => setPessoa(e.target.value)} autoFocus />
        </div>
        {jaRecebido.length > 0 && pessoa.trim() !== divisao.pessoa && (
          <div className="alert alert-amber" role="status">Os {jaRecebido.length} recebimento{jaRecebido.length === 1 ? '' : 's'} já marcado{jaRecebido.length === 1 ? '' : 's'} desta divisão ({fmt(jaRecebido.reduce((t, r) => t + Number(r.valor_recebido), 0))}) passa{jaRecebido.length === 1 ? '' : 'm'} a ser de <b>{pessoa.trim() || 'quem você digitar'}</b>.</div>
        )}
        <div className="dv-passo">Quanto ela paga</div>
        <Pilulas rotulo="Como informar" valor={modo} onChange={(m) => { setModo(m); setValor('') }} opcoes={[['valor', divisao.tipo === 'fixo' ? 'Em reais (por mês)' : 'Em reais (total)'], ['percentual', 'Em porcentagem']]} />
        <div className="dv-valor-linha">
          <div className="form-group">
            <label htmlFor="ed-valor">{modo === 'valor' ? 'Valor (R$)' : 'Porcentagem (%)'}</label>
            <CampoDinheiro id="ed-valor" value={valor} onChange={setValor} prefixo={modo === 'valor' ? 'R$' : null} />
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="ed-obs">Observação (opcional)</label>
          <input id="ed-obs" value={obs} onChange={(e) => setObs(e.target.value)} />
        </div>
        {parte > 0 && !excede && <div className="alert alert-blue">{pessoa.trim() || 'A pessoa'} paga {fmt(parte)}{divisao.tipo === 'fixo' ? ' por mês' : ''}.</div>}
        {excede && <div className="alert alert-red">A soma das partes passa do valor do item ({fmt(base)}). Diminua o valor.</div>}
        <div className="modal-footer">
          <FaltaPreencher itens={[['a pessoa', !!pessoa.trim()], ['o valor', v > 0]]} />
          <button type="button" className="btn btn-ghost" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!valido || !mudou || salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar alterações'}</button>
        </div>
      </div>
    </div>
  )
}

// Telefones das pessoas (WhatsApp): config.telefones_pessoas = { nome: "5511912345678" }, valem para todos os aparelhos.
const telefonesDe = (store) => (store.config && typeof store.config.telefones_pessoas === 'object' && store.config.telefones_pessoas) || {}
// Valida, normaliza e grava o número de UMA pessoa. Devolve 'salvo' | 'removido' | 'igual' | 'invalido' | 'erro'.
async function gravarTelefone(store, nome, texto) {
  const vazio = String(texto).trim() === ''
  const novo = vazio ? null : normalizarTelefone(texto)
  if (!vazio && !novo) return 'invalido'
  const atualMapa = telefonesDe(store)
  if ((novo || '') === (atualMapa[nome] || '')) return 'igual'
  const mapa = { ...atualMapa }
  if (novo) mapa[nome] = novo; else delete mapa[nome]
  const ok = await store.definirConfig?.('telefones_pessoas', mapa)
  return ok === false ? 'erro' : novo ? 'salvo' : 'removido'
}

// Cadastrar ou mudar o WhatsApp de uma pessoa (pelo 📞 do cartão dela).
function TelefonePessoa({ store, nome, aoFechar }) {
  const salvo = telefonesDe(store)[nome] || ''
  const [txt, setTxt] = useState(salvo ? formatarTelefone(salvo) : '')
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function salvar() {
    setOcupado(true)
    const r = await gravarTelefone(store, nome, txt)
    setOcupado(false)
    if (r === 'invalido') return setMsg('invalido')
    if (r === 'erro') return setMsg('erro')
    aoFechar()
  }
  return (
    <div className="overlay" onClick={(e) => { if (e.target.className === 'overlay') aoFechar() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={`Telefone de ${nome}`}>
        <div className="modal-title">WhatsApp de {nome}</div>
        <p className="cad-sub" style={{ marginTop: 0 }}>Com o número salvo, o botão do WhatsApp na mensagem de cobrança abre direto a conversa com {nome}. Fica guardado para todos os seus aparelhos.</p>
        <div className="form-group">
          <label htmlFor="tp-tel">Número com DDD</label>
          <input id="tp-tel" type="tel" inputMode="tel" autoComplete="off" autoFocus value={txt} onChange={(e) => { setTxt(e.target.value); setMsg('') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); salvar() } }} placeholder="(11) 91234-5678" aria-describedby="tp-ajuda" />
          <small id="tp-ajuda" role="status" className={`cad-sub${msg ? ' dv-tel-erro' : ''}`}>{msg === 'invalido' ? 'Número inválido. Use DDD + número, por exemplo (11) 91234-5678.' : msg === 'erro' ? 'Não consegui salvar agora. Tente de novo.' : 'Aceita (11) 91234-5678, 11912345678 ou +55 11 91234-5678.'}</small>
        </div>
        <div className="modal-footer">
          {salvo && <a className="btn btn-ghost" href={linkWhatsapp('', salvo)} target="_blank" rel="noreferrer" style={{ marginRight: 'auto' }}>Abrir conversa</a>}
          <button type="button" className="btn btn-ghost" onClick={aoFechar}>Cancelar</button>
          {salvo && <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={() => { setTxt(''); setMsg('') }}>Limpar</button>}
          <button type="button" className="btn btn-primary" disabled={ocupado} onClick={salvar}>{ocupado ? 'Salvando…' : txt.trim() === '' && salvo ? 'Remover número' : 'Salvar'}</button>
        </div>
      </div>
    </div>
  )
}

// Mensagem de cobrança: o que uma pessoa ainda deve, pronto para copiar ou mandar pelo WhatsApp (editável antes de enviar).
async function copiarTexto(t) {
  try { await navigator.clipboard.writeText(t); return true } catch { /* sem permissão da área de transferência */ }
  try { const el = document.createElement('textarea'); el.value = t; el.style.position = 'fixed'; el.style.opacity = '0'; document.body.appendChild(el); el.select(); const ok = document.execCommand('copy'); document.body.removeChild(el); return ok } catch { return false }
}
function CobrancaDivisao({ store, mes, pessoas, inicial, aoFechar }) {
  const [anteriores, setAnteriores] = useState(false)
  const lerPix = () => { try { return localStorage.getItem('cobranca_pix') || '' } catch { return '' } }
  const [pix, setPix] = useState(lerPix)
  const opcoes = { incluirAnteriores: anteriores }
  const lista = quemCobrar(store, mes, pessoas, opcoes)
  const [pessoa, setPessoa] = useState(inicial && lista.some((x) => x.pessoa === inicial) ? inicial : lista[0]?.pessoa || '')
  const atual = lista.find((x) => x.pessoa === pessoa) || lista[0] || null
  const gerado = atual ? textoCobranca({ pessoa: atual.pessoa, mes, itens: atual.itens, total: atual.total, fmt, pix }) : ''
  const [editado, setEditado] = useState(null) // texto digitado à mão (vale até mudar pessoa, período ou Pix)
  const [copiado, setCopiado] = useState('')
  const texto = editado ?? gerado
  // WhatsApp de cada pessoa: guardado na configuração do app (config.telefones_pessoas = { nome: "5511912345678" }), vale para todos os aparelhos
  const telefones = telefonesDe(store)
  const nomeAtual = atual?.pessoa || ''
  const salvoAtual = telefones[nomeAtual] || ''
  const [telTxt, setTelTxt] = useState(null) // texto digitado (null = mostra o número salvo da pessoa escolhida)
  const [telMsg, setTelMsg] = useState('') // '' | 'salvo' | 'invalido'
  const telMostrado = telTxt ?? (salvoAtual ? formatarTelefone(salvoAtual) : '')
  async function salvarTelefone() {
    if (!nomeAtual) return
    if (telTxt === null) return // nada digitado
    const vazio = telTxt.trim() === ''
    const novo = vazio ? null : normalizarTelefone(telTxt)
    if (!vazio && !novo) { setTelMsg('invalido'); return }
    if ((novo || '') === salvoAtual) { setTelMsg(''); setTelTxt(null); return }
    const mapa = { ...telefones }
    if (novo) mapa[nomeAtual] = novo; else delete mapa[nomeAtual]
    const ok = await store.definirConfig?.('telefones_pessoas', mapa)
    if (ok !== false) { setTelMsg(novo ? 'salvo' : ''); setTelTxt(null) }
  }
  const mudar = (fn) => { setEditado(null); setCopiado(''); fn() }
  const gravarPix = (v) => { mudar(() => setPix(v)); try { localStorage.setItem('cobranca_pix', v) } catch { /* sem armazenamento */ } }
  async function copiar() { const ok = await copiarTexto(texto); setCopiado(ok ? 'ok' : 'erro'); setTimeout(() => setCopiado(''), 2500) }
  async function compartilhar() { try { await navigator.share({ text: texto }) } catch { /* cancelou */ } }

  return (
    <div className="overlay" onClick={(e) => { if (e.target.className === 'overlay') aoFechar() }}>
      <div className="modal" data-sem-enter role="dialog" aria-modal="true" aria-label="Mensagem de cobrança">
        <div className="modal-title">Mensagem de cobrança · {mesLabel(mes)}</div>
        {lista.length === 0 ? (
          <EstadoVazio titulo="Nada pendente para cobrar" texto={anteriores ? 'Ninguém tem parte em aberto.' : `Ninguém tem parte em aberto em ${mesLabel(mes)}. Marque "incluir meses anteriores" para ver o que ficou para trás.`} />
        ) : (
          <>
            <div className="dv-nomes" role="group" aria-label="Quem cobrar">
              {lista.map((x) => <button key={x.pessoa} type="button" className={`btn btn-sm ${atual?.pessoa === x.pessoa ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={atual?.pessoa === x.pessoa} onClick={() => mudar(() => { setPessoa(x.pessoa); setTelTxt(null); setTelMsg('') })}>{x.pessoa} · {fmt(x.total)}</button>)}
            </div>
            <label className="dv-cob-check"><input type="checkbox" aria-label="Incluir meses anteriores em aberto" checked={anteriores} onChange={(e) => mudar(() => setAnteriores(e.target.checked))} /> Incluir meses anteriores em aberto</label>
            <div className="form-group">
              <label htmlFor="cb-tel">WhatsApp de {nomeAtual} (com DDD)</label>
              <input id="cb-tel" type="tel" inputMode="tel" autoComplete="off" value={telMostrado} onChange={(e) => { setTelTxt(e.target.value); setTelMsg('') }} onBlur={salvarTelefone} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); salvarTelefone() } }} placeholder="(11) 91234-5678" aria-describedby="cb-tel-ajuda" />
              <small id="cb-tel-ajuda" className={`cad-sub${telMsg === 'invalido' ? ' dv-tel-erro' : ''}`} role="status">
                {telMsg === 'invalido' ? 'Número inválido. Use DDD + número, por exemplo (11) 91234-5678.' : telMsg === 'salvo' ? '✓ Número salvo: o botão do WhatsApp abre direto a conversa com ' + nomeAtual + '.' : salvoAtual ? `Salvo. O botão do WhatsApp abre direto a conversa com ${nomeAtual}.` : 'Opcional. Com o número salvo, o WhatsApp abre direto a conversa.'}
              </small>
            </div>
            <div className="form-group">
              <label htmlFor="cb-pix">Chave Pix ou recado (opcional, fica salvo neste aparelho)</label>
              <input id="cb-pix" value={pix} onChange={(e) => gravarPix(e.target.value)} placeholder="ex.: gi@email.com" />
            </div>
            <div className="form-group">
              <label htmlFor="cb-texto">Mensagem (você pode editar antes de enviar)</label>
              <textarea id="cb-texto" className="dv-cob-texto" rows={Math.min(14, texto.split('\n').length + 1)} value={texto} onChange={(e) => { setEditado(e.target.value); setCopiado('') }} />
            </div>
            {copiado === 'erro' && <div className="alert alert-amber" role="status">Não consegui copiar sozinho. Toque no texto, selecione tudo e copie.</div>}
          </>
        )}
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={aoFechar}>Fechar</button>
          {texto && <>
            {typeof navigator !== 'undefined' && navigator.share && <button type="button" className="btn btn-ghost" onClick={compartilhar}>Compartilhar</button>}
            <a className="btn btn-ghost" href={linkWhatsapp(texto, salvoAtual)} target="_blank" rel="noreferrer">{salvoAtual ? `WhatsApp de ${nomeAtual}` : 'WhatsApp'}</a>
            <button type="button" className="btn btn-primary" onClick={copiar}>{copiado === 'ok' ? '✓ Copiado' : 'Copiar mensagem'}</button>
          </>}
        </div>
      </div>
    </div>
  )
}

export default function Divididos({ store }) {
  const { divisoes, divisoesOk, marcarRepasse, desmarcarRepasse, delDivisao } = store
  const [mes, setMes] = useState(nowYM())
  const [pessoaF, setPessoaF] = useState('') // '' = todas as pessoas
  const [situacaoF, setSituacaoF] = useState('') // '' | 'receber' | 'recebido'
  const [buscaL, setBuscaL] = useState('')
  const [editando, setEditando] = useState(null) // divisão em edição
  const [cobrando, setCobrando] = useState(false)
  const [novaAberta, setNovaAberta] = useState(false)
  const [telefoneDe, setTelefoneDe] = useState(null) // nome da pessoa cujo telefone está sendo editado
  const noInicio = !!store.inicioApp && mes <= store.inicioApp

  if (!divisoesOk) {
    return (
      <div className="page">
        <div className="alert alert-amber">
          <strong>Falta criar as tabelas de Divididos no banco.</strong> Rode o arquivo <code>inbox/18_divisoes.sql</code> no SQL Editor do Supabase e recarregue esta página.
        </div>
      </div>
    )
  }

  const r = resumoRepasses(store, mes)
  const meses = Array.from({ length: 37 }, (_, i) => addMonths(nowYM(), i - 24))
  const deve = saldoPorPessoa(store, meses)
  const totalDeve = Object.values(deve).reduce((s, x) => s + x, 0)
  // quem aparece nos filtros: quem tem divisão cadastrada (mesmo sem nada a receber agora)
  const pessoasDiv = [...new Set([...divisoes.map((d) => d.pessoa), ...r.itens.map((i) => i.pessoa)])].filter(Boolean).sort((x, y) => x.localeCompare(y, 'pt-BR'))
  const { combina } = compilar(buscaL)
  const filtroLigado = !!(pessoaF || situacaoF || buscaL.trim())
  const itensF = r.itens.filter((i) => (!pessoaF || i.pessoa === pessoaF)
    && (!situacaoF || (situacaoF === 'receber' ? !i.recebido : i.recebido))
    && combina({ texto: `${i.pessoa} ${i.descricao} ${i.divisao.observacao || ''}`, valor: [i.esperado, i.valorRecebido], data: null }))
  const somaF = (f) => Math.round(itensF.reduce((t, i) => t + f(i), 0) * 100) / 100
  const aReceberF = somaF((i) => (i.recebido ? 0 : i.esperado))
  const recebidoF = somaF((i) => i.valorRecebido || 0)
  const divisoesF = divisoes.filter((d) => (!pessoaF || d.pessoa === pessoaF) && combina({ texto: `${d.pessoa} ${descricaoDoItem(store, d)} ${d.observacao || ''}`, valor: [Number(d.valor)], data: null }))
  const pendentesF = itensF.filter((i) => !i.recebido)
  // uma linha por divisão cadastrada; se ela tem parte neste mês, vem junto (para marcar como recebida ali mesmo)
  const hojeYM = nowYM()
  const pendPorDivisao = new Map()
  for (const m of meses) {
    for (const i of repassesDoMes(store, m)) {
      if (i.recebido) continue
      if (i.tipo === 'fixo') { const desde = String(i.divisao.criada_em || '').slice(0, 7); if (m > hojeYM || (desde && m < desde)) continue }
      if (!pendPorDivisao.has(i.divisao.id)) pendPorDivisao.set(i.divisao.id, [])
      pendPorDivisao.get(i.divisao.id).push({ mes: m, item: i })
    }
  }
  const linhasF = divisoesF
    .map((d) => {
      const pend = pendPorDivisao.get(d.id) || []
      return { d, item: r.itens.find((i) => i.divisao.id === d.id) || null, devidas: pend.filter((x) => x.mes <= mes), futuras: pend.filter((x) => x.mes > mes) }
    })
    .filter(({ item, devidas }) => !situacaoF || (situacaoF === 'receber' ? devidas.length > 0 : !!item?.recebido))

  async function receber(i, mesRef = mes) {
    const quando = mesRef === mes ? '' : ` (parte de ${mesLabel(mesRef)})`
    const t = await pedir(`Quanto ${i.pessoa} pagou de "${i.descricao}"${quando}? (R$)`, String(i.esperado).replace('.', ','))
    if (t === null) return
    const v = lerNum(t)
    if (!(v >= 0) || Number.isNaN(v)) return avisar('Valor inválido.\n\nDigite só números, com vírgula nos centavos (ex.: 312,40).')
    await marcarRepasse(i.divisao.id, mesRef, v)
  }
  // "ela pagou tudo": marca como recebidas, pelo valor esperado, todas as partes pendentes que estão na lista filtrada
  // lista = [{ mes, item }]: partes do mês e as atrasadas de meses anteriores
  async function receberTodas(lista, nomePessoa) {
    const total = Math.round(lista.reduce((t, x) => t + x.item.esperado, 0) * 100) / 100
    const atrasadas = lista.filter((x) => x.mes < mes).length
    if (!await confirmar({ titulo: 'Marcar como recebido', texto: `Marcar ${lista.length} ${lista.length === 1 ? 'parte' : 'partes'} de ${nomePessoa} como recebidas, pelo valor esperado (${fmt(total)})${atrasadas ? `, incluindo ${atrasadas} de meses anteriores` : ''}?\n\nO valor é abatido do que ${nomePessoa} deve. Você pode desfazer cada uma depois.`, confirmar: 'Marcar como recebido' })) return
    for (const x of lista) { const ok = await marcarRepasse(x.item.divisao.id, x.mes, x.item.esperado); if (ok === false) break }
  }

  return (
    <div className="page">
      <div className="alert alert-blue">
        Aqui você marca a parte de uma compra ou conta fixa que é de outra pessoa. A fatura e a conta continuam com o valor cheio; o teto e as
        categorias contam só a sua parte; e o que a pessoa te devolve só entra na sua receita quando você marcar como recebido.
      </div>

      {novaAberta
        ? <NovaDivisao store={store} pessoaInicial={pessoaF} aoEscolherPessoa={setPessoaF} aoFechar={() => setNovaAberta(false)} />
        : <button type="button" className="btn btn-primary dv-nova-btn" onClick={() => setNovaAberta(true)}>+ Nova divisão{pessoaF ? ` com ${pessoaF}` : ''}</button>}
      {cobrando && <CobrancaDivisao store={store} mes={mes} pessoas={pessoasDiv} inicial={pessoaF} aoFechar={() => setCobrando(false)} />}
      {telefoneDe && <TelefonePessoa store={store} nome={telefoneDe} aoFechar={() => setTelefoneDe(null)} />}
      {editando && <EditarDivisao store={store} divisao={editando} nomes={[...new Set([...pessoasDiv, ...(store.pessoas || []).map((p) => p.nome)])]} aoFechar={() => setEditando(null)} />}

      {pessoasDiv.length > 0 && (
        <div className="dv-quem" role="group" aria-label="Filtrar por pessoa">
          <button type="button" className={`dv-quem-card${!pessoaF ? ' ativo' : ''}`} aria-pressed={!pessoaF} onClick={() => setPessoaF('')}>
            <span>Todas</span><b className="mono">{fmt(totalDeve)}</b><small>em aberto</small>
          </button>
          {pessoasDiv.map((n) => {
            const tel = telefonesDe(store)[n] || ''
            return (
              <div key={n} className="dv-quem-item">
                <button type="button" className={`dv-quem-card${pessoaF === n ? ' ativo' : ''}`} aria-pressed={pessoaF === n} onClick={() => setPessoaF(pessoaF === n ? '' : n)}>
                  <span>{n}</span><b className="mono">{fmt(deve[n] || 0)}</b><small>{(deve[n] || 0) > 0 ? 'em aberto' : 'nada a receber'}</small>
                </button>
                <button type="button" className={`dv-quem-tel${tel ? ' tem' : ''}`} onClick={() => setTelefoneDe(n)} title={tel ? `WhatsApp: ${formatarTelefone(tel)}` : 'Adicionar o WhatsApp'} aria-label={tel ? `Telefone de ${n}: ${formatarTelefone(tel)}. Editar` : `Adicionar o telefone de ${n}`}>{tel ? '📞' : '📞＋'}</button>
              </div>
            )
          })}
        </div>
      )}

      <div className="toolbar" style={{ marginBottom: 12 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => setMes(addMonths(mes, -1))} disabled={noInicio} title={noInicio ? `O app começou em ${mesLabel(store.inicioApp)}` : undefined} aria-label="Mês anterior">←</button>
        <strong style={{ minWidth: 110, textAlign: 'center' }}>{mesLabel(mes)}</strong>
        <button className="btn btn-ghost btn-sm" onClick={() => setMes(addMonths(mes, 1))} aria-label="Próximo mês">→</button>
        <CampoBusca valor={buscaL} onChange={setBuscaL} placeholder="Buscar nas partes e divisões…" largura={260} />
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setCobrando(true)} title="Mensagem pronta com o que está pendente, para copiar ou mandar pelo WhatsApp">💬 Cobrar</button>
        <Pilulas rotulo="Situação" valor={situacaoF} onChange={setSituacaoF} opcoes={[['', 'Todas'], ['receber', 'A receber'], ['recebido', 'Recebidas']]} />
      </div>

      <div className="indicadores">
        <Indicador rotulo={`A receber neste mês${pessoaF ? ` · ${pessoaF}` : ''}`} valor={fmt(filtroLigado ? aReceberF : r.aReceber)} tom="aviso" />
        <Indicador rotulo={`Recebido neste mês${pessoaF ? ` · ${pessoaF}` : ''}`} valor={fmt(filtroLigado ? recebidoF : r.recebido)} tom="ok" />
        <Indicador rotulo={pessoaF ? `${pessoaF} deve (em aberto)` : 'A receber (em aberto)'} valor={fmt(pessoaF ? deve[pessoaF] || 0 : totalDeve)} />
      </div>
      <ResumoFiltro ativo={filtroLigado} mostrando={itensF.length} total={r.itens.length} onLimpar={() => { setPessoaF(''); setSituacaoF(''); setBuscaL('') }} />

      <div className="section-label">{mesLabel(mes)} · por pessoa</div>
      {divisoes.length === 0 ? (
        <EstadoVazio titulo="Nenhuma divisão cadastrada ainda" texto="Use o formulário acima para dividir uma compra ou conta fixa com outra pessoa." />
      ) : linhasF.length === 0 ? (
        <EstadoVazio titulo="Nada com esses filtros" texto="Tente outra pessoa, outra situação ou limpe a busca." acao="Limpar filtros" aoClicar={() => { setPessoaF(''); setSituacaoF(''); setBuscaL('') }} />
      ) : (
        <div className="card">
          {porPessoa(linhasF, (x) => x.d.pessoa).map(([nome, linhas]) => {
            const pend = linhas.flatMap((x) => x.devidas)
            return (
              <details key={nome} className="dv-secao" open aria-label={`Divisões de ${nome}`}>
                <summary className="dv-secao-titulo">
                  <b>{nome}</b>
                  <span className="dv-secao-nums"><span className="mono">{fmt(pend.reduce((t, x) => t + x.item.esperado, 0))}</span> a receber até {mesLabel(mes)}{pend.some((x) => x.mes < mes) ? ` (inclui ${fmt(pend.filter((x) => x.mes < mes).reduce((t, x) => t + x.item.esperado, 0))} de meses anteriores)` : ''} · deve <b className="mono">{fmt(deve[nome] || 0)}</b> no total</span>
                </summary>
                {pend.length > 0 && (
                  <div className="dv-lote">
                    <span className="cad-sub">{pend.length} {pend.length === 1 ? 'parte' : 'partes'} a receber de {nome} neste mês</span>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => receberTodas(pend, nome)}>{nome} pagou tudo</button>
                  </div>
                )}
                <Lista rotulo={`Divisões com ${nome}`}>
                  {linhas.map(({ d, item: i, devidas, futuras }) => {
                    const c = d.tipo === 'compra' ? (store.compras || []).find((x) => x.id === d.ref_id) : null
                    const n = Number(c?.parcelas) || 1
                    const it = n > 1 ? parcelasDaDivisao(d, n) : null
                    const maisAntiga = devidas[0] || null
                    const atraso = devidas.filter((x) => x.mes < mes)
                    const prox = !maisAntiga ? futuras[0] || null : null
                    const valorDevido = devidas.reduce((t, x) => t + x.item.esperado, 0)
                    const regra = `${d.modo === 'percentual' ? `${Number(d.valor)}%` : fmt(d.valor)}${d.tipo === 'fixo' ? ' por mês' : ''}${it ? ` · em ${n}×${it.todas ? '' : ` (parcelas ${it.de} a ${it.ate})`}` : ''}`
                    return (
                      <ItemLista key={d.id} titulo={descricaoDoItem(store, d)}
                        selos={<><Selo tom="neutro">{d.tipo === 'fixo' ? 'conta fixa' : 'compra'}</Selo>{maisAntiga ? <Selo tom="aviso">{atraso.length ? `${atraso.length} ${atraso.length === 1 ? 'mês' : 'meses'} em atraso` : 'a receber'}</Selo> : i?.recebido ? <Selo tom="ok">{`recebido${i.recebidoEm ? ` em ${brData(i.recebidoEm)}` : ''}`}</Selo> : prox ? <Selo tom="aviso">{`a receber em ${mesLabel(prox.mes)}`}</Selo> : <Selo tom="ok">tudo recebido</Selo>}{i?.parcela && <Selo tom="neutro">{`parcela ${i.parcela.num}/${i.parcela.total}`}</Selo>}</>}
                        valor={maisAntiga ? fmt(valorDevido) : i ? fmt(i.recebido ? i.valorRecebido : i.esperado) : null} tomValor={!maisAntiga && i?.recebido ? 'ok' : undefined}
                        meta={<span>Regra: {regra}{d.observacao ? ` · ${d.observacao}` : ''}</span>}
                        acoes={<>
                          {maisAntiga
                            ? <button className="btn btn-primary btn-sm" onClick={() => receber(maisAntiga.item, maisAntiga.mes)} title={`Registra o recebimento da parte de ${mesLabel(maisAntiga.mes)}`}>Recebi</button>
                            : prox
                              ? <button className="btn btn-primary btn-sm" onClick={() => receber(prox.item, prox.mes)} title={`Registra o recebimento da parte de ${mesLabel(prox.mes)}`}>Recebi</button>
                              : <button className="btn btn-ghost btn-sm" disabled title="Nada pendente nesta divisão">Recebi</button>}
                          {i?.recebido && <button className="btn btn-ghost btn-sm" onClick={() => desmarcarRepasse(d.id, mes)}>Desfazer recebimento</button>}
                          <button className="btn btn-ghost btn-sm" onClick={() => setEditando(d)}>Editar<span className="so-leitor"> divisão com {d.pessoa}</span></button>
                          <button className="btn btn-danger fx-remover" onClick={async () => { if (await confirmar(`Apagar a divisão com ${d.pessoa}? Os valores já recebidos dela também somem.`)) delDivisao(d) }} aria-label={`Apagar divisão com ${d.pessoa}`}>Apagar</button>
                        </>} />
                    )
                  })}
                </Lista>
              </details>
            )
          })}
        </div>
      )}
    </div>
  )
}
