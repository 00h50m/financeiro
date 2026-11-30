import { useState } from 'react'
import Comparativo from './Comparativo'
import { fmt, mesLabel, corPessoa } from '../../lib/utils'
import { divisaoDaLinha, totalDaCompraDaLinha, parcelasDaCompraDaLinha, rotuloDivisao } from '../../lib/divisaoImportacao'
import CampoDinheiro from '../ui/CampoDinheiro'
import { MOTIVO, ROTULO_MOTIVO } from '../../lib/conciliacaoFatura'
import ParcelamentoPrevia from './ParcelamentoPrevia'
import { ehCompraDividida } from '../../lib/planoImportacao'
import { opcaoDaLinha } from '../../lib/parcelamentoImportacao'
import { gerarParcelas } from '../../lib/utils'

const dm = (d) => String(d || '').slice(0, 10).split('-').reverse().slice(0, 2).join('/')

function situacao(l) {
  if (l.grupo === 'ignorada') return ['badge-gray', 'Pagamento: não entra no total']
  if (l.grupo === 'registrada') {
    if (l.moverParaEstaFatura) return ['badge-blue', 'Será movida para esta fatura']
    if (l.decisao === 'atualizar') return ['badge-blue', 'Valor será atualizado']
    if (l.decisao === 'manter') return ['badge-gray', 'Mesma compra · valor mantido']
    if (l.fixoVinculado) return ['badge-blue', { passar: 'Conta fixa passa para este cartão', valor: 'Mesma conta fixa', nenhuma: 'Mesma conta fixa (como está)' }[l.fixoVinculado.acao]]
    return ['badge-green', l.confirmada ? 'Mesma compra (confirmada)' : 'Já registrada']
  }
  if (l.grupo === 'nova') return l.selecionada ? ['badge-blue', 'Nova · será importada'] : ['badge-gray', 'Nova · deixada de fora']
  if (l.adiada) return ['badge-amber', 'Revisar depois']
  return ['badge-amber', ROTULO_MOTIVO[l.motivos[0]] || 'Revisar']
}

// Dividir a linha com outra pessoa (ex.: "a Mãe paga 50%"). A compra entra com o valor cheio da fatura e a divisão é registrada em Divididos depois da importação.
function DividirLinha({ l, nomes, modoValor, atualizarLinha }) {
  const d = l.dividirCom || { pessoa: '', tipo: 'percentual', valor: '' }
  const pronta = divisaoDaLinha(l, modoValor)
  const total = totalDaCompraDaLinha(l, modoValor)
  const n = parcelasDaCompraDaLinha(l)
  const mudar = (patch) => atualizarLinha(l._id, { dividirCom: { ...d, ...patch } })
  const limpar = () => atualizarLinha(l._id, { dividirCom: undefined })
  const outros = nomes.filter((x) => x !== l.pessoa)
  const incompleta = l.dividirCom && !pronta
  return (
    <details className="imp-dividir" open={!!l.dividirCom}>
      <summary>{pronta ? `Dividida com ${pronta.pessoa}: ${fmt(pronta.parte)}` : 'Dividir com outra pessoa'}</summary>
      <p className="cad-sub" style={{ margin: '6px 0' }}>A compra entra com o valor cheio da fatura ({fmt(total)}{n > 1 ? `, ${n}× de ${fmt(total / n)}` : ''}) e a parte da outra pessoa fica "a receber" em Divididos. O teto e as categorias contam só a sua parte.</p>
      <div className="dv-nomes">
        {outros.map((nm) => <button key={nm} type="button" className={`btn btn-sm ${d.pessoa === nm ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={d.pessoa === nm} onClick={() => mudar({ pessoa: nm })}>{nm}</button>)}
      </div>
      <div className="imp-grade-campos">
        <label>Quem paga a parte<input value={d.pessoa} onChange={(e) => mudar({ pessoa: e.target.value })} placeholder="ex.: Mãe" list={`imp-dv-${l._id}`} /><datalist id={`imp-dv-${l._id}`}>{outros.map((nm) => <option key={nm} value={nm} />)}</datalist></label>
        <label>Como informar
          <select value={d.tipo} onChange={(e) => mudar({ tipo: e.target.value, valor: '' })}>
            <option value="percentual">Em porcentagem</option>
            {n > 1 && <option value="parcela">Em reais por parcela</option>}
            <option value="total">Em reais (total da compra)</option>
          </select>
        </label>
        <label>{d.tipo === 'percentual' ? 'Porcentagem (%)' : d.tipo === 'parcela' ? 'Valor dela por parcela (R$)' : 'Valor dela (R$)'}
          <CampoDinheiro value={d.valor} onChange={(v) => mudar({ valor: v })} prefixo={d.tipo === 'percentual' ? null : 'R$'} placeholder={d.tipo === 'percentual' ? '50' : '0,00'} aria-label="Valor da divisão" />
        </label>
      </div>
      <div className="imp-acoes">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => mudar({ tipo: 'percentual', valor: '50' })}>Metade (50%)</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => mudar({ tipo: 'percentual', valor: '100' })}>Tudo dela (100%)</button>
        {l.dividirCom && <button type="button" className="link-btn" onClick={limpar}>não dividir</button>}
      </div>
      {pronta && <p className="cad-sub" style={{ margin: '4px 0 0' }}>{pronta.pessoa} paga <b>{fmt(pronta.parte)}</b>; a sua parte fica <b>{fmt(total - pronta.parte)}</b>.</p>}
      {incompleta && <p className="cad-sub" style={{ margin: '4px 0 0', color: 'var(--cor-aviso)' }}>Divisão incompleta: informe quem paga e um valor que não passe da compra. Enquanto isso, ela não será registrada.</p>}
    </details>
  )
}

// Divisão em poucos toques, direto na linha fechada: "Dividir" → quem paga → quanto (50%, 100%, outro valor), ou "Repetir" a última.
// A divisão só é registrada em Divididos depois que você confirma a importação (nada é gravado antes).
function DivisaoRapida({ l, nomes, modoValor, ultima, aplicar, aoAbrirCompleta }) {
  const [passo, setPasso] = useState(null) // null | 'pessoa' | 'valor'
  const [pessoa, setPessoa] = useState('')
  const [aviso, setAviso] = useState('')
  const pronta = divisaoDaLinha(l, modoValor)
  const outros = nomes.filter((x) => x !== l.pessoa)
  if (!outros.length) return null
  const total = totalDaCompraDaLinha(l, modoValor)
  const tentar = (d) => {
    if (!divisaoDaLinha({ ...l, dividirCom: d }, modoValor)) { setAviso(`${rotuloDivisao(d, fmt)} não cabe nesta compra (${fmt(total)}).`); return }
    setAviso(''); aplicar(d); setPasso(null); setPessoa('')
  }
  if (pronta) {
    return (
      <div className="imp-rapida ok" role="group" aria-label="Divisão desta linha">
        <span className="imp-rapida-chip">👥 {rotuloDivisao(l.dividirCom, fmt)} · <b className="mono">{fmt(pronta.parte)}</b></span>
        <button type="button" className="link-btn" onClick={aoAbrirCompleta}>Mudar</button>
        <button type="button" className="link-btn" onClick={() => aplicar(undefined)} aria-label={`Tirar a divisão de ${l.identificacao?.trim() || l.descricao}`}>Tirar</button>
      </div>
    )
  }
  return (
    <div className={`imp-rapida ${passo === null ? 'discreta' : ''}`} role="group" aria-label="Dividir esta linha">
      {passo === null && (
        <>
          <button type="button" className="link-btn imp-dividir-discreto" onClick={() => { setAviso(''); setPasso('pessoa') }}>dividir</button>
          {ultima && ultima.pessoa !== l.pessoa && <button type="button" className="link-btn imp-dividir-discreto" onClick={() => tentar(ultima)} title="Aplica de novo a última divisão que você fez">↻ repetir: {rotuloDivisao(ultima, fmt)}</button>}
        </>
      )}
      {passo === 'pessoa' && (
        <>
          <span className="imp-rapida-pergunta">Quem paga?</span>
          {outros.map((nm) => <button key={nm} type="button" className="btn btn-ghost btn-sm" onClick={() => { setPessoa(nm); setPasso('valor') }}>{nm}</button>)}
          <button type="button" className="link-btn" onClick={() => setPasso(null)}>cancelar</button>
        </>
      )}
      {passo === 'valor' && (
        <>
          <span className="imp-rapida-pergunta">{pessoa} paga:</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => tentar({ pessoa, tipo: 'percentual', valor: '50' })}>Metade</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => tentar({ pessoa, tipo: 'percentual', valor: '100' })}>Tudo</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { aplicar({ pessoa, tipo: 'percentual', valor: '' }); setPasso(null); aoAbrirCompleta() }}>Outro valor…</button>
          <button type="button" className="link-btn" onClick={() => setPasso('pessoa')}>voltar</button>
        </>
      )}
      {aviso && <span className="imp-rapida-aviso" role="status">{aviso}</span>}
    </div>
  )
}

export default function CartaoLinha({ l, aberto: abertoInicial, valorLinha, mesFatura, cartaoId, cartoes, fechamentos = [], categorias, pessoas, bancoV2, modoValor, acoes, nomesDivisao = [], divisoesOk = false }) {
  const [aberto, setAberto] = useState(abertoInicial)
  const { atualizarLinha, decidir, escolherParcelamento, mudarCategoria } = acoes
  const [cor, texto] = situacao(l)
  const corr = l.correspondencia
  // linha que já tem compra lançada no app: mostra o nome e a categoria DA COMPRA (a sugestão do app para linha nova não vale aqui), a menos que a pessoa tenha corrigido
  const vinculada = (l.grupo === 'revisao' || l.grupo === 'registrada') && corr?.compra && !l.fixoCandidato && !l.fixoVinculado
  const nome = vinculada && !l.ajusteNome ? (corr.compra.identificacao?.trim() || corr.compra.descricao) : (l.identificacao?.trim() || l.descricao)
  const pessoaMostrada = vinculada && !l.ajustePessoa ? (corr.compra.pessoa || l.pessoa) : l.pessoa
  const catMostrada = vinculada && !l.ajusteCategoria ? { c: corr.compra.categoria, s: corr.compra.subcategoria } : { c: l.categoria, s: l.subcategoria }
  const emAndamento = (Number(l.parcela_atual) || 1) > 1
  const parcelaEsperada = corr?.parcelaEsperada ?? (corr?.compra && mesFatura ? gerarParcelas(corr.compra, cartoes).find((p) => p.mes === mesFatura)?.num : undefined)
  const mesmoCartao = corr?.compra && corr.compra.cartao_id === cartaoId
  const motivo = l.motivos[0]
  const catEditor = vinculada && !l.ajusteCategoria ? (corr.compra.categoria || '') : l.categoria
  const subEditor = vinculada && !l.ajusteCategoria ? (corr.compra.subcategoria || '') : l.subcategoria
  const subs = categorias.find((c) => c.nome === (vinculada ? catEditor : l.categoria))?.subcategorias || []
  const dividida = ehCompraDividida(corr?.compra)
  const recorrente = acoes.recorrenciaDe?.(l) || null
  const fixoMarcado = recorrente ? acoes.fixoMarcado?.(l._id) : false
  const botao = (rotulo, decisao, extra = {}) => (
    <button key={decisao + rotulo} type="button" className={`btn btn-sm ${extra.primario ? 'btn-primary' : 'btn-ghost'}`} disabled={extra.desabilitado} title={extra.dica} onClick={() => decidir(l._id, decisao)}>{rotulo}</button>
  )

  return (
    <article className={`imp-linha ${l.grupo} ${aberto ? 'aberta' : ''}`}>
      <button type="button" className="imp-linha-topo" onClick={() => setAberto((a) => !a)} aria-expanded={aberto}>
        <span className="imp-data">{dm(l.data)}</span>
        <span className="imp-nome">
          <b>{nome}</b>
          {(l.descricaoOriginal || '').trim() && l.descricaoOriginal.trim().toLowerCase() !== nome.toLowerCase() && <small>{l.descricaoOriginal}</small>}
        </span>
        <span className="imp-valor mono" style={{ color: Number(l.valor) < 0 ? 'var(--green)' : undefined }}>{fmt(valorLinha)}</span>
      </button>
      <div className="imp-linha-meta">
        <span className="cad-sub">{catMostrada.c ? `${catMostrada.c}${catMostrada.s ? ` › ${catMostrada.s}` : ''}` : 'sem categoria'}{emAndamento ? ` · parcela ${l.parcela_atual}/${l.parcela_total}` : Number(l.parcela_total) > 1 ? ` · 1/${l.parcela_total}` : ''}{l.natureza === 'credito' ? ' · estorno/crédito' : l.natureza === 'encargo' ? ' · encargo' : ''}{l.repetidaNoArquivo ? ' · repetida no arquivo' : ''}</span>
        <span className="imp-selos">{recorrente && <span className="badge badge-blue" title="Aparece todo mês: pode virar conta fixa">recorrente</span>}{pessoaMostrada && <span className={`badge badge-${corPessoa(pessoas, pessoaMostrada)}`} title="Pessoa do lançamento">{pessoaMostrada}</span>}<span className={`badge ${cor}`}>{texto}</span></span>
      </div>

      {l.grupo === 'nova' && !aberto && (
        <div className="imp-rapida discreta"><button type="button" className="link-btn imp-dividir-discreto" onClick={() => setAberto(true)}>✎ editar dados</button></div>
      )}

      {l.grupo === 'nova' && divisoesOk && l.incluir !== false && (
        <DivisaoRapida l={l} nomes={nomesDivisao} modoValor={modoValor} ultima={acoes.ultimaDivisao} aplicar={(d) => atualizarLinha(l._id, { dividirCom: d })} aoAbrirCompleta={() => setAberto(true)} />
      )}

      {aberto && (
        <div className="imp-linha-corpo">
          {l.grupo === 'revisao' && <p className="imp-explica">{MOTIVO[motivo]}{l.motivos.length > 1 ? ` (${l.motivos.slice(1).map((m) => ROTULO_MOTIVO[m].toLowerCase()).join(', ')})` : ''}</p>}

          {corr?.compra && l.grupo !== 'ignorada' && <Comparativo linha={l} valorLinha={valorLinha} mesFatura={mesFatura} parcelaEsperada={parcelaEsperada} />}

          {l.grupo === 'ignorada' && (
            <div className="imp-acoes">
              <span className="imp-explica">O app ignorou esta linha porque parece pagamento ou saldo da fatura anterior.</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => atualizarLinha(l._id, { naturezaManual: Number(l.valor) < 0 ? 'credito' : 'encargo' })}>Não é pagamento: contar na fatura</button>
            </div>
          )}
          {recorrente && l.grupo === 'nova' && (
            <label className="imp-recorrente">
              <input type="checkbox" checked={!!fixoMarcado} onChange={() => acoes.alternarFixo(l._id)} aria-label={`Cadastrar ${nome} também como conta fixa`} />
              <span><b>Parece uma cobrança recorrente</b> ({recorrente.ocorrencias} meses antes, perto de {fmt(recorrente.medio || recorrente.ultimo)}{recorrente.variavel ? ', valor variável' : ''}).<br />
                Cadastrar também como <b>conta fixa</b> a partir do mês seguinte? Esta cobrança entra como compra normal.</span>
            </label>
          )}
          {/* ações por tipo de pendência */}
          {l.grupo === 'revisao' && (motivo === 'correspondencia_provavel' || motivo === 'parcelamento_ambiguo') && (
            l.motivos.includes('parcelamento_ambiguo') ? (
              <>
                <p className="imp-explica" style={{ margin: 0 }}>Esta é a parcela {l.parcela_atual} de {l.parcela_total}. O aplicativo identificou um <b>possível parcelamento existente</b> ({corr.compra.identificacao || corr.compra.descricao}, {corr.compra.parcelas}x), mas o calendário dele não bate com esta fatura. Confirme se deseja vincular esta parcela a ele ou criar um novo parcelamento.</p>
                <div className="imp-acoes">{botao('Vincular a este parcelamento', 'mesma', { primario: true, dica: 'Não cria nada: a parcela fica ligada ao parcelamento existente' })}{botao('Criar novo parcelamento', 'outra', { dica: 'Trata como um parcelamento diferente e mostra as opções de registro' })}{botao('Revisar depois', 'depois')}</div>
              </>
            ) : (
              <div className="imp-acoes">{botao('É a mesma compra', 'mesma', { primario: true, dica: 'Vincula ao lançamento existente, sem criar outro' })}{botao('É outra compra', 'outra', { dica: 'Cria um novo lançamento' })}{botao('Revisar depois', 'depois')}</div>
            )
          )}
          {l.grupo === 'revisao' && l.fixoCandidato && (
            <>
              <p className="imp-explica" style={{ margin: 0 }}>
                {motivo === 'conta_fixa_valor'
                  ? <>Conta fixa <b>{l.fixoCandidato.nome}</b> deste cartão: cadastrada em <b>{fmt(l.fixoCandidato.valor)}</b>, a fatura traz <b>{fmt(valorLinha)}</b>.{l.fixoCandidato.variavel ? ' É uma conta de valor variável: o valor deste mês passa a ser o da fatura.' : ' O valor cadastrado é fixo: se o preço mudou, atualize em Contas fixas.'}</>
                  : <>Conta fixa <b>{l.fixoCandidato.nome}</b> ({fmt(l.fixoCandidato.valor)}) está cadastrada <b>fora do cartão</b>. Importar esta linha contaria a cobrança duas vezes.</>}
              </p>
              <div className="imp-acoes">
                {motivo === 'conta_fixa_valor'
                  ? botao(l.fixoCandidato.variavel ? `É a conta fixa: registrar ${fmt(valorLinha)} neste mês` : 'É a conta fixa (não importar)', 'mesma', { primario: true, dica: 'Vincula à conta fixa, sem criar outra compra' })
                  : <>{botao('Passar a conta fixa para este cartão', 'passar', { primario: true, dica: 'A conta fixa passa a ser cobrada neste cartão (vale para todos os meses) e a linha não é importada' })}{botao('É a mesma, deixar como está', 'mesma', { dica: 'Não importa a linha e não mexe na conta fixa' })}</>}
                {botao('É outra compra', 'outra', { dica: 'Importa como compra normal' })}
                {botao('Revisar depois', 'depois')}
              </div>
            </>
          )}
          {l.grupo === 'revisao' && motivo === 'valor_diferente' && (
            <>
              <div className="imp-acoes">
                {botao('Manter o valor lançado', 'manter', { dica: 'É a mesma compra; o valor no app não muda e a diferença continua na conciliação' })}
                {botao(`Atualizar para ${fmt(valorLinha)}`, 'atualizar', { primario: true, desabilitado: !bancoV2 || dividida, dica: dividida ? 'Compra dividida em categorias: edite em Compras' : !bancoV2 ? 'Rode o inbox/38 no Supabase para atualizar valores' : 'Muda o valor da compra lançada para o da fatura' })}
                {botao('É outra compra', 'outra')}{botao('Revisar depois', 'depois')}
              </div>
              <p className="cad-sub">Manter não muda nada no app. Atualizar altera o valor da compra lançada (fica na auditoria). Outra compra cria um lançamento novo e deixa a existente sem par na fatura.</p>
            </>
          )}
          {l.grupo === 'revisao' && motivo === 'outra_fatura' && (
            <div className="imp-acoes">
              {botao('Colocar nesta fatura', 'mover', { primario: true, desabilitado: !bancoV2 || !mesmoCartao, dica: !mesmoCartao ? 'A compra é de outro cartão' : !bancoV2 ? 'Rode o inbox/38 no Supabase para mover compras de fatura' : `Passa a contar na fatura de ${mesLabel(mesFatura)}` })}
              {botao('Deixar como está', 'mesma', { dica: 'É a mesma compra e fica na outra fatura' })}{botao('Revisar depois', 'depois')}
            </div>
          )}
          {l.grupo === 'revisao' && (motivo === 'parcelamento_sem_registro' || motivo === 'parcelamento_inconsistente') && <ParcelamentoPrevia l={l} mesFatura={mesFatura} modoValor={modoValor} cartoes={cartoes} fechamentos={fechamentos} inconsistente={motivo === 'parcelamento_inconsistente'} escolher={escolherParcelamento} decidir={decidir} />}
          {l.grupo === 'revisao' && motivo === 'dados_incompletos' && <p className="imp-erro">Para importar, complete: {l.bloqueios.join(' · ')}.</p>}

          {l.decisao && l.grupo !== 'nova' && <button type="button" className="link-btn" onClick={() => decidir(l._id, null)}>desfazer minha decisão</button>}
          {l.decisao === 'outra' && <button type="button" className="link-btn" onClick={() => decidir(l._id, null)}>desfazer: voltar a comparar com o lançamento existente</button>}
          {l.grupo === 'nova' && opcaoDaLinha(l) && <p className="cad-sub" style={{ margin: 0 }}>Parcelamento: {opcaoDaLinha(l) === 'completo' ? 'será criado por completo' : 'será registrada só esta parcela'}. <button type="button" className="link-btn" onClick={() => escolherParcelamento(l._id, null)}>alterar a escolha</button></p>}

          {/* compra já lançada no app: dá para corrigir o nome e a categoria dela (o app às vezes sugere errado) */}
          {vinculada && (
            <details className="imp-editar" open={!!(l.ajusteNome || l.ajusteCategoria || l.ajustePessoa)}>
              <summary>Corrigir nome, categoria e pessoa{l.ajusteNome || l.ajusteCategoria || l.ajustePessoa ? ' (alterado)' : ''}</summary>
              <p className="cad-sub" style={{ margin: '6px 0' }}>Aqui aparece o que está lançado no aplicativo. O que você mudar vale para a compra lançada depois que você confirmar{dividida ? ' (compra dividida em categorias: só o nome muda)' : ''}.</p>
              <div className="imp-grade-campos">
                <label>Nome (o que é)<input value={l.ajusteNome ? l.identificacao : (corr.compra.identificacao || '')} onChange={(e) => atualizarLinha(l._id, { identificacao: e.target.value, identificacaoSugerida: false, ajusteNome: true })} placeholder={corr.compra.descricao} /></label>
                {!dividida && <>
                  <label>Categoria<select value={catEditor} onChange={(e) => { const cat = e.target.value; const sb = categorias.find((c) => c.nome === cat)?.subcategorias || []; atualizarLinha(l._id, { categoria: cat, subcategoria: sb.length === 1 ? sb[0] : '', sugerida: false, ajusteCategoria: true }) }}><option value="">Selecione…</option>{categorias.map((c) => <option key={c.id}>{c.nome}</option>)}</select></label>
                  <label>Subcategoria<select value={subEditor} disabled={!catEditor} onChange={(e) => atualizarLinha(l._id, { categoria: catEditor, subcategoria: e.target.value, sugerida: false, ajusteCategoria: true })}><option value="">{catEditor ? 'Escolha a subcategoria…' : 'Escolha a categoria antes'}</option>{subs.map((x) => <option key={x}>{x}</option>)}</select></label>
                </>}
                <label>Pessoa (de quem é)<select value={pessoaMostrada} onChange={(e) => atualizarLinha(l._id, { pessoa: e.target.value, ajustePessoa: true })}>{!pessoas.some((p) => p.nome === pessoaMostrada) && pessoaMostrada && <option>{pessoaMostrada}</option>}{pessoas.map((p) => <option key={p.id}>{p.nome}</option>)}</select></label>
              </div>
              {(l.ajusteNome || l.ajusteCategoria || l.ajustePessoa) && <button type="button" className="link-btn" onClick={() => atualizarLinha(l._id, { ajusteNome: false, ajusteCategoria: false, ajustePessoa: false })}>desfazer e usar os dados do aplicativo</button>}
            </details>
          )}

          {/* edição: só do que ainda pode virar lançamento */}
          {(l.grupo === 'nova' || motivo === 'dados_incompletos' || motivo === 'parcelamento_sem_registro') && (
            <div className="imp-campos">
              {l.grupo === 'nova' && <label className="imp-importar"><input type="checkbox" checked={l.incluir !== false} onChange={(e) => atualizarLinha(l._id, { incluir: e.target.checked, incluirManual: true })} /> Importar esta linha</label>}
              {l.grupo === 'nova' && divisoesOk && l.incluir !== false && l.dividirCom && <DividirLinha l={l} nomes={nomesDivisao} modoValor={modoValor} atualizarLinha={atualizarLinha} />}
              <details className="imp-editar" open={motivo === 'dados_incompletos' || l.grupo === 'nova'}>
                <summary>Editar dados da compra</summary>
                <div className="imp-grade-campos">
                <label>Nome (o que é) <span className="cad-sub">opcional</span><input value={l.identificacao} onChange={(e) => atualizarLinha(l._id, { identificacao: e.target.value, identificacaoSugerida: false })} placeholder={l.descricao} /></label>
                <label>Descrição no cartão<input value={l.descricao} onChange={(e) => atualizarLinha(l._id, { descricao: e.target.value })} /></label>
                <label>Data<input type="date" value={l.data} onChange={(e) => atualizarLinha(l._id, { data: e.target.value })} /></label>
                <label>Valor<input inputMode="decimal" value={l.valor} onChange={(e) => atualizarLinha(l._id, { valor: e.target.value })} /></label>
                <label>Categoria
                  <select value={l.categoria} onChange={(e) => mudarCategoria(l._id, e.target.value)}><option value="">Selecione…</option>{categorias.map((c) => <option key={c.id}>{c.nome}</option>)}</select>
                  {l.sugerida && <span className="cad-sub">sugerida {l.fonteSugestao === 'historico' ? 'pelo histórico' : 'pelo nome'}</span>}
                </label>
                <label>Subcategoria<select value={l.subcategoria} disabled={!l.categoria} onChange={(e) => atualizarLinha(l._id, { subcategoria: e.target.value, sugerida: false })}><option value="">{l.categoria ? 'Escolha a subcategoria…' : 'Escolha a categoria antes'}</option>{subs.map((s) => <option key={s}>{s}</option>)}</select></label>
                <label>Pessoa<select value={l.pessoa} onChange={(e) => atualizarLinha(l._id, { pessoa: e.target.value })}>{pessoas.map((p) => <option key={p.id}>{p.nome}</option>)}</select></label>
                <label>Observação<input value={l.observacao} onChange={(e) => atualizarLinha(l._id, { observacao: e.target.value })} /></label>
                </div>
              </details>
            </div>
          )}
          <p className="cad-sub imp-original">No cartão: {l.descricaoOriginal || l.descricao}</p>
        </div>
      )}
    </article>
  )
}
