import { useMemo, useState } from 'react'
import NavMes, { Pilulas } from './NavMes'
import ModalAtendimento from './atendimentos/ModalAtendimento'
import ModalCliente from './atendimentos/ModalCliente'
import ModalServico from './atendimentos/ModalServico'
import ModalPacote from './atendimentos/ModalPacote'
import ModalProduto from './atendimentos/ModalProduto'
import ModalVenda from './atendimentos/ModalVenda'
import RelatorioAtendimentos from './atendimentos/RelatorioAtendimentos'
import { fmt, fmtK, nowYM, hojeSP } from '../lib/utils'
import { textoDuracao } from '../lib/aulas'
import { saldoPacote, situacaoPacote, valorVenda, retornosPendentes, aniversariantes, mensagemRetorno, mensagemAniversario } from '../lib/atendimentosExtra'
import { STATUS, FORMAS, atendimentosDoMes, porData, resumoMes, resumoClientes, patchRealizar, patchReceber, patchDesfazer, patchEncerrar, lucro } from '../lib/atendimentos'
import { confirmar } from '../lib/dialogos'
import Selo from './ui/Selo'
import Indicador from './ui/Indicador'
import EstadoVazio from './ui/EstadoVazio'
import { Lista, ItemLista } from './ui/Lista'
import { CampoBusca } from './FiltroLista'

const COR_STATUS = { agendado: 'info', realizado: 'ok', cancelado: 'neutro', faltou: 'erro' }
const dataBr = (d) => d.split('-').reverse().join('/')
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const rotuloDia = (d, hoje) => `${d === hoje ? 'Hoje · ' : ''}${DIAS[new Date(`${d}T12:00:00Z`).getUTCDay()]}, ${dataBr(d).slice(0, 5)}`
const zap = (t, msg = '') => `https://wa.me/55${String(t || '').replace(/\D/g, '').replace(/^55/, '')}${msg ? `?text=${encodeURIComponent(msg)}` : ''}`
const somarDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const SITUACAO_PACOTE = { ativo: ['ok', 'em andamento'], esgotado: ['neutro', 'esgotado'], vencido: ['erro', 'vencido'], inativo: ['neutro', 'inativo'] }

// "Recebeu agora?" ao marcar como realizado (ou ao marcar recebido depois).
function ModalRecebimento({ titulo, onConfirmar, onClose, permitirDepois = true }) {
  const [forma, setForma] = useState('Pix')
  return (
    <div className="overlay" onClick={(e) => { if (e.target.className === 'overlay') onClose() }}>
      <div className="modal" style={{ maxWidth: 400 }}>
        <div className="modal-title">{titulo}</div>
        <div className="form-group"><label>Forma de pagamento</label><select value={forma} onChange={(e) => setForma(e.target.value)}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select></div>
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
          {permitirDepois && <button className="btn btn-ghost" onClick={() => onConfirmar({ pago: false })}>Ainda não pagou</button>}
          <button className="btn btn-primary" onClick={() => onConfirmar({ pago: true, forma })}>Já recebi</button>
        </div>
      </div>
    </div>
  )
}

// Atendimentos (perfil esteticista): agenda do mês, clientes e serviços. O que se atende entra na renda do mês.
export default function Atendimentos({ store, visaoInicial = 'agenda' }) {
  const { clientes, servicos, atendimentos, atendimentosOk, pacotes = [], produtos = [], vendasProdutos = [], pacotesOk = false, salvarCliente, salvarServico, salvarAtendimento, removerCliente, removerServico, removerAtendimento, salvarPacote, removerPacote, salvarProduto, removerProduto, registrarVendaProduto, removerVendaProduto } = store
  const hoje = hojeSP()
  const [mes, setMes] = useState(nowYM())
  const [visao, setVisao] = useState(visaoInicial)
  const [filtro, setFiltro] = useState('')
  const [busca, setBusca] = useState('')
  const [modal, setModal] = useState(null) // { tipo: 'atendimento'|'cliente'|'servico'|'recebimento', ... }

  const doMes = useMemo(() => atendimentosDoMes(atendimentos, mes, filtro || null).sort(porData), [atendimentos, mes, filtro])
  const r = useMemo(() => resumoMes(atendimentosDoMes(atendimentos, mes)), [atendimentos, mes])
  const porDia = useMemo(() => { const m = new Map(); for (const a of doMes) m.set(a.data, [...(m.get(a.data) || []), a]); return [...m.entries()] }, [doMes])
  const clienteDe = (id) => clientes.find((c) => c.id === id)
  const resumoCli = useMemo(() => resumoClientes(clientes, atendimentos), [clientes, atendimentos])
  const lista = resumoCli.filter(({ cliente: c }) => !busca.trim() || `${c.nome} ${c.telefone || ''}`.toLowerCase().includes(busca.trim().toLowerCase()))

  const retornos = useMemo(() => (pacotesOk ? retornosPendentes({ clientes, atendimentos, servicos, hoje }) : []), [pacotesOk, clientes, atendimentos, servicos, hoje])
  const aniv = useMemo(() => aniversariantes(clientes, hoje, 14), [clientes, hoje])
  // Pacotes vendidos e produtos vendidos no mês também entram no faturado e no a receber.
  const extra = useMemo(() => {
    const pac = pacotes.filter((p) => p.ativo !== false && String(p.data_venda).slice(0, 7) === mes)
    const ven = vendasProdutos.filter((v) => String(v.data).slice(0, 7) === mes)
    const soma = (l, f) => Math.round(l.reduce((t, x) => t + f(x), 0) * 100) / 100
    return { pacotes: soma(pac, (p) => Number(p.valor)), produtos: soma(ven, valorVenda), aReceber: soma(pac.filter((p) => !p.pago), (p) => Number(p.valor)) + soma(ven.filter((v) => !v.pago), valorVenda), lucroProdutos: soma(ven, (v) => (Number(v.quantidade) || 0) * ((Number(v.valor_unit) || 0) - (Number(v.custo_unit) || 0))) }
  }, [pacotes, vendasProdutos, mes])

  if (!atendimentosOk) {
    return <div className="page"><div className="alert alert-amber"><strong>Falta criar as tabelas dos atendimentos.</strong> Rode o arquivo <code>inbox/34_atendimentos.sql</code> no SQL Editor do Supabase e recarregue esta página.</div></div>
  }

  const salvarVendaPaga = async (v) => { await store.salvarVendaProduto({ id: v.id, pago: true, data_pagamento: hoje, forma_pagamento: v.forma_pagamento || 'Pix' }) }
  const salvarComPatch = (a, patch) => salvarAtendimento({ id: a.id, ...patch })
  async function confirmarRealizado(a, { pago, forma }) {
    const ok = await salvarComPatch(a, patchRealizar(a, { pago, forma, hoje }))
    if (ok) setModal(null)
  }
  async function confirmarReceber(a, { forma }) {
    const ok = await salvarComPatch(a, patchReceber(a, { forma, hoje }))
    if (ok) setModal(null)
  }
  const encerrar = async (a, status) => await confirmar(status === 'faltou' ? `Marcar que ${clienteDe(a.cliente_id)?.nome || 'a cliente'} faltou? Não conta na receita.` : 'Cancelar este atendimento? Não conta na receita.') && salvarComPatch(a, patchEncerrar(status))
  const desfazer = async (a) => await confirmar('Voltar este atendimento para "agendado"? O recebimento é desmarcado.') && salvarComPatch(a, patchDesfazer())

  const cartao = (a) => {
    const c = clienteDe(a.cliente_id)
    return (
      <ItemLista key={a.id} titulo={`${a.horario ? `${a.horario} · ` : ''}${c?.nome || '—'}`}
        selos={<><Selo tom={COR_STATUS[a.status]}>{STATUS[a.status]}</Selo>{a.status === 'realizado' && !a.pago && <Selo tom="aviso">a receber</Selo>}</>}
        valor={fmt(a.valor)}
        meta={<span>{a.servico_nome} · {textoDuracao(a.duracao_min)}{a.pacote_id ? ' · sessão de pacote' : ''}{a.observacao ? ` · ${a.observacao}` : ''}{Number(a.custo_material) > 0 ? ` · sobra ${fmt(lucro(a))}` : ''}</span>}
        acoes={<>
          {a.status === 'agendado' && <button className="btn btn-primary btn-sm" onClick={() => (a.pacote_id ? salvarComPatch(a, patchRealizar(a, { pago: true, hoje })) : setModal({ tipo: 'realizado', a }))}>✓ Realizado</button>}
          {a.status === 'realizado' && !a.pago && <button className="btn btn-primary btn-sm" onClick={() => setModal({ tipo: 'receber', a })}>Marcar recebido</button>}
          {c?.telefone && <a className="btn btn-ghost btn-sm" href={zap(c.telefone)} target="_blank" rel="noreferrer">WhatsApp</a>}
          <button className="btn btn-ghost btn-sm" onClick={() => setModal({ tipo: 'atendimento', atendimento: a })}>Editar</button>
          {a.status === 'agendado' && <button className="link-btn" onClick={() => encerrar(a, 'cancelado')}>cancelar</button>}
          {a.status === 'agendado' && <button className="link-btn" onClick={() => encerrar(a, 'faltou')}>faltou</button>}
          {a.status !== 'agendado' && <button className="link-btn" onClick={() => desfazer(a)}>desfazer</button>}
        </>} />
    )
  }

  return (
    <div className="page">
      {modal?.tipo === 'atendimento' && (
        <ModalAtendimento atendimento={modal.atendimento} dataInicial={modal.data} clienteInicial={modal.clienteId} pacoteInicial={modal.pacoteId} pacotes={pacotes} pacotesOk={pacotesOk} clientes={clientes} servicos={servicos} atendimentos={atendimentos}
          onSalvar={salvarAtendimento} onRemover={removerAtendimento} onNovaCliente={() => setModal({ tipo: 'cliente', voltar: modal })} onClose={() => setModal(null)} />
      )}
      {modal?.tipo === 'cliente' && <ModalCliente cliente={modal.cliente} onSalvar={salvarCliente} onRemover={removerCliente} onClose={() => setModal(modal.voltar || null)} />}
      {modal?.tipo === 'pacote' && <ModalPacote pacote={modal.pacote} clienteInicial={modal.clienteId} clientes={clientes} servicos={servicos} onSalvar={salvarPacote} onRemover={removerPacote} onClose={() => setModal(null)} />}
      {modal?.tipo === 'produto' && <ModalProduto produto={modal.produto} onSalvar={salvarProduto} onRemover={removerProduto} onClose={() => setModal(null)} />}
      {modal?.tipo === 'venda' && <ModalVenda produtoInicial={modal.produtoId} produtos={produtos} clientes={clientes} onSalvar={registrarVendaProduto} onClose={() => setModal(null)} />}
      {modal?.tipo === 'servico' && <ModalServico servico={modal.servico} comRetorno={pacotesOk} onSalvar={salvarServico} onRemover={removerServico} onClose={() => setModal(null)} />}
      {modal?.tipo === 'realizado' && <ModalRecebimento titulo="Atendimento realizado" onConfirmar={(x) => confirmarRealizado(modal.a, x)} onClose={() => setModal(null)} />}
      {modal?.tipo === 'receber' && <ModalRecebimento titulo="Marcar como recebido" permitirDepois={false} onConfirmar={(x) => confirmarReceber(modal.a, x)} onClose={() => setModal(null)} />}

      <div className="pag-topo">
        <NavMes mes={mes} onChange={setMes} />
        <div className="aulas-acoes">
          <button className="btn btn-primary" disabled={!clientes.length} onClick={() => setModal({ tipo: 'atendimento' })}>+ Atendimento</button>
          <button className="btn btn-ghost" onClick={() => setModal({ tipo: 'cliente' })}>+ Cliente</button>
        </div>
      </div>

      <div className="indicadores" aria-label="Resumo do mês">
        <Indicador rotulo="Faturado" valor={fmtK(r.faturado + extra.pacotes + extra.produtos)} tom="ok" sub={`${r.realizados} ${r.realizados === 1 ? 'atendimento' : 'atendimentos'}${extra.pacotes ? ` + ${fmtK(extra.pacotes)} em pacotes` : ''}${extra.produtos ? ` + ${fmtK(extra.produtos)} em produtos` : ''}`} />
        <Indicador rotulo="Previsto" valor={fmtK(r.previsto)} tom="info" sub={`${r.agendados} agendado${r.agendados === 1 ? '' : 's'}`} />
        <Indicador rotulo="A receber" valor={fmtK(r.aReceber + extra.aReceber)} tom="aviso" sub={`recebido ${fmtK(r.recebido)}`} />
        <Indicador rotulo="Sobra (sem material)" valor={fmtK(r.lucro + extra.pacotes + extra.lucroProdutos)} sub={r.cancelados + r.faltas ? `${r.cancelados} cancelado${r.cancelados === 1 ? '' : 's'} · ${r.faltas} falta${r.faltas === 1 ? '' : 's'}` : `material ${fmtK(r.material)}`} />
      </div>

      <Pilulas rotulo="Visão" valor={visao} onChange={setVisao} opcoes={[['agenda', 'Agenda'], ['clientes', 'Clientes'], ['servicos', 'Serviços'], ...(pacotesOk ? [['retornos', `Retornos${retornos.length + aniv.length ? ` (${retornos.length + aniv.length})` : ''}`], ['pacotes', 'Pacotes'], ['produtos', 'Produtos'], ['relatorio', 'Relatório']] : [])]} />

      {visao === 'agenda' && (
        <div style={{ marginTop: 12 }}>
          {clientes.length > 0 && (
            <div className="aulas-acoes" style={{ marginBottom: 10 }}>
              <select value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar por cliente"><option value="">Todas as clientes</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
            </div>
          )}
          {!clientes.length ? (
            <EstadoVazio titulo="Comece cadastrando a primeira cliente" texto="Cadastre a cliente e os serviços que você faz. Depois é só marcar os atendimentos na agenda." acao="+ Cliente" aoClicar={() => setModal({ tipo: 'cliente' })} />
          ) : !servicos.length ? (
            <div className="alert alert-blue">Cadastre seus serviços (preço, duração e material) na aba <b>Serviços</b>: ao marcar um atendimento, o valor já vem preenchido.</div>
          ) : null}
          {porDia.length === 0 && clientes.length > 0 && <EstadoVazio titulo="Nenhum atendimento neste mês" texto="Toque em + Atendimento para marcar o primeiro." acao="+ Atendimento" aoClicar={() => setModal({ tipo: 'atendimento' })} />}
          {porDia.map(([dia, itens]) => (
            <div key={dia} className="card at-dia">
              <div className="at-dia-titulo"><span className="at-dia-nome">{rotuloDia(dia, hoje)}</span><span className="cad-sub"> · {itens.length} {itens.length === 1 ? 'atendimento' : 'atendimentos'}</span></div>
              <Lista rotulo={rotuloDia(dia, hoje)}>{itens.map(cartao)}</Lista>
            </div>
          ))}
        </div>
      )}

      {visao === 'clientes' && (
        <div style={{ marginTop: 12 }}>
          <div style={{ marginBottom: 10 }}><CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por nome ou telefone" largura={360} /></div>
          {lista.length === 0 ? (
            clientes.length ? <EstadoVazio titulo="Ninguém encontrado" texto="Tente outro nome ou telefone." acao="Limpar busca" aoClicar={() => setBusca('')} /> : <EstadoVazio titulo="Nenhuma cliente cadastrada ainda" texto="Cadastre a primeira para marcar atendimentos." acao="+ Cliente" aoClicar={() => setModal({ tipo: 'cliente' })} />
          ) : (
            <div className="card">
              <Lista rotulo="Clientes">
                {lista.map(({ cliente: c, total, gasto, ultimo, proximo, aReceber: devendo }) => (
                  <ItemLista key={c.id} titulo={c.nome}
                    selos={<>{c.ativo === false && <Selo tom="neutro">inativa</Selo>}{devendo > 0 && <Selo tom="aviso">{`deve ${fmt(devendo)}`}</Selo>}</>}
                    meta={<span>{total} {total === 1 ? 'atendimento' : 'atendimentos'}{gasto > 0 ? ` · ${fmt(gasto)}` : ''}{ultimo ? ` · último ${dataBr(ultimo)}` : ''}{proximo ? ` · próximo ${dataBr(proximo)}` : ''}{c.observacoes ? ` · ${c.observacoes}` : ''}</span>}
                    acoes={<>
                      <button className="btn btn-primary btn-sm" onClick={() => setModal({ tipo: 'atendimento', clienteId: c.id })}>Marcar</button>
                      {c.telefone && <a className="btn btn-ghost btn-sm" href={zap(c.telefone)} target="_blank" rel="noreferrer">WhatsApp</a>}
                      <button className="btn btn-ghost btn-sm" onClick={() => setModal({ tipo: 'cliente', cliente: c })}>Editar</button>
                    </>} />
                ))}
              </Lista>
            </div>
          )}
        </div>
      )}

      {visao === 'servicos' && (
        <div style={{ marginTop: 12 }}>
          <div className="aulas-acoes" style={{ marginBottom: 10 }}><button className="btn btn-primary" onClick={() => setModal({ tipo: 'servico' })}>+ Serviço</button></div>
          {servicos.length === 0 ? <EstadoVazio titulo="Nenhum serviço ainda" texto="Cadastre o nome, o preço, quanto tempo leva e o material que gasta." acao="+ Serviço" aoClicar={() => setModal({ tipo: 'servico' })} /> : (
            <div className="card">
              <Lista rotulo="Serviços">
                {servicos.map((sv) => (
                  <ItemLista key={sv.id} titulo={sv.nome} selos={sv.ativo === false ? <Selo tom="neutro">inativo</Selo> : null} valor={fmt(sv.preco)}
                    meta={<span>{textoDuracao(sv.duracao_min)}{Number(sv.custo_material) ? ` · material ${fmt(sv.custo_material)}` : ''} · sobra {fmt(Number(sv.preco) - Number(sv.custo_material || 0))}{pacotesOk && sv.retorno_dias ? ` · volta a cada ${sv.retorno_dias} dias` : ''}</span>}
                    acoes={<button className="btn btn-ghost btn-sm" onClick={() => setModal({ tipo: 'servico', servico: sv })}>Editar</button>} />
                ))}
              </Lista>
            </div>
          )}
        </div>
      )}
      {visao === 'retornos' && (
        <div style={{ marginTop: 12 }}>
          <div className="section-label">para chamar (já passou da hora de voltar)</div>
          {retornos.length === 0 ? (
            <EstadoVazio titulo={servicos.some((x) => x.retorno_dias) ? 'Ninguém para chamar agora 🎉' : 'Nada para chamar ainda'} texto={servicos.some((x) => x.retorno_dias) ? 'Quando alguém passar da hora de voltar, aparece aqui.' : 'Em Serviços, informe de quantos em quantos dias a cliente costuma voltar (ex.: limpeza de pele a cada 30 dias). Aí a lista aparece aqui.'} />
          ) : (
            <div className="card">
              <Lista rotulo="Clientes para chamar">
                {retornos.map((x) => (
                  <ItemLista key={x.cliente.id} titulo={x.cliente.nome}
                    selos={<Selo tom={x.dias < 0 ? 'erro' : 'aviso'}>{x.dias < 0 ? `${-x.dias} ${-x.dias === 1 ? 'dia' : 'dias'} de atraso` : x.dias === 0 ? 'volta hoje' : `em ${x.dias} ${x.dias === 1 ? 'dia' : 'dias'}`}</Selo>}
                    meta={<span>último: {x.servico_nome} em {dataBr(x.ultimo.data)}</span>}
                    acoes={<>
                      {x.cliente.telefone && <a className="btn btn-primary btn-sm" href={zap(x.cliente.telefone, mensagemRetorno(x))} target="_blank" rel="noreferrer">Chamar no WhatsApp</a>}
                      <button className="btn btn-ghost btn-sm" onClick={() => setModal({ tipo: 'atendimento', clienteId: x.cliente.id })}>Agendar</button>
                      <button className="link-btn" onClick={() => salvarCliente({ id: x.cliente.id, retorno_adiado_ate: somarDias(hoje, 15) })}>já chamei (esconder 15 dias)</button>
                      <button className="link-btn" onClick={async () => await confirmar(`Marcar ${x.cliente.nome} como inativa? Ela sai das listas.`) && salvarCliente({ id: x.cliente.id, ativo: false })}>não volta mais</button>
                    </>} />
                ))}
              </Lista>
            </div>
          )}
          <div className="section-label">aniversários nos próximos 14 dias</div>
          {aniv.length === 0 ? <EstadoVazio titulo="Nenhum aniversário por perto" texto="Cadastre a data de nascimento no cadastro da cliente." /> : (
            <div className="card">
              <Lista rotulo="Aniversários">
                {aniv.map((a) => (
                  <ItemLista key={a.cliente.id} titulo={a.cliente.nome} meta={<span>{a.dias === 0 ? 'hoje' : `em ${a.dias} ${a.dias === 1 ? 'dia' : 'dias'} (${dataBr(a.data).slice(0, 5)})`} · {a.idade} anos</span>}
                    acoes={a.cliente.telefone ? <a className="btn btn-ghost btn-sm" href={zap(a.cliente.telefone, mensagemAniversario(a))} target="_blank" rel="noreferrer">Dar parabéns</a> : null} />
                ))}
              </Lista>
            </div>
          )}
        </div>
      )}

      {visao === 'pacotes' && (
        <div style={{ marginTop: 12 }}>
          <div className="aulas-acoes" style={{ marginBottom: 10 }}><button className="btn btn-primary" disabled={!clientes.length} onClick={() => setModal({ tipo: 'pacote' })}>+ Pacote</button></div>
          {pacotes.length === 0 ? <EstadoVazio titulo="Nenhum pacote vendido ainda" texto="Venda 5 ou 10 sessões de uma vez e acompanhe quantas faltam." acao={clientes.length ? '+ Pacote' : null} aoClicar={() => setModal({ tipo: 'pacote' })} /> : (
            <div className="card">
              <Lista rotulo="Pacotes">
                {pacotes.map((p) => {
                  const sd = saldoPacote(p, atendimentos)
                  const sit = situacaoPacote(p, atendimentos, hoje)
                  const [tom, rot] = SITUACAO_PACOTE[sit]
                  return (
                    <ItemLista key={p.id} titulo={p.nome} selos={<><Selo tom={tom}>{rot}</Selo>{!p.pago && <Selo tom="aviso">a receber</Selo>}</>} valor={fmt(p.valor)}
                      meta={<span>{clienteDe(p.cliente_id)?.nome || '—'} · vendido em {dataBr(p.data_venda)}{p.validade ? ` · vale até ${dataBr(p.validade)}` : ''} · {fmt(sd.valorSessao)} por sessão</span>}
                      acoes={<>
                        {sit === 'ativo' && sd.restam > 0 && <button className="btn btn-primary btn-sm" onClick={() => setModal({ tipo: 'atendimento', clienteId: p.cliente_id, pacoteId: p.id })}>Marcar sessão</button>}
                        {!p.pago && <button className="btn btn-ghost btn-sm" onClick={() => salvarPacote({ id: p.id, pago: true, data_pagamento: hoje, forma_pagamento: p.forma_pagamento || 'Pix' })}>Marcar recebido</button>}
                        <button className="btn btn-ghost btn-sm" onClick={() => setModal({ tipo: 'pacote', pacote: p })}>Editar</button>
                      </>}>
                      <div className="aulas-meta-barra" style={{ margin: '8px 0 4px' }} role="progressbar" aria-valuenow={sd.feitas} aria-valuemin={0} aria-valuemax={sd.total} aria-label="Sessões feitas">
                        <span className="apur" style={{ width: `${Math.round((sd.feitas / sd.total) * 100)}%` }} />
                      </div>
                      <div className="cad-sub">{sd.feitas} de {sd.total} sessões feitas{sd.reservadas ? ` · ${sd.reservadas} marcada${sd.reservadas > 1 ? 's' : ''}` : ''} · {sd.restam ? `${sd.restam} para marcar` : sit === 'esgotado' ? 'todas feitas' : 'todas marcadas'}</div>
                    </ItemLista>
                  )
                })}
              </Lista>
            </div>
          )}
        </div>
      )}

      {visao === 'produtos' && (
        <div style={{ marginTop: 12 }}>
          <div className="aulas-acoes" style={{ marginBottom: 10 }}>
            <button className="btn btn-primary" disabled={!produtos.some((p) => p.ativo !== false)} onClick={() => setModal({ tipo: 'venda' })}>Vender produto</button>
            <button className="btn btn-ghost" onClick={() => setModal({ tipo: 'produto' })}>+ Produto</button>
          </div>
          {produtos.length === 0 ? <EstadoVazio titulo="Nenhum produto cadastrado" texto="Cadastre cremes e outros itens que você vende, com preço, custo e estoque." acao="+ Produto" aoClicar={() => setModal({ tipo: 'produto' })} /> : (
            <div className="card">
              <Lista rotulo="Produtos">
                {produtos.map((p) => (
                  <ItemLista key={p.id} titulo={p.nome}
                    selos={<>{p.ativo === false && <Selo tom="neutro">inativo</Selo>}{p.ativo !== false && p.estoque <= 0 && <Selo tom="erro">sem estoque</Selo>}{p.ativo !== false && p.estoque > 0 && p.estoque <= 2 && <Selo tom="aviso">estoque baixo</Selo>}</>}
                    valor={fmt(p.preco)}
                    meta={<span>estoque {p.estoque}{Number(p.custo) ? ` · custo ${fmt(p.custo)}` : ''}</span>}
                    acoes={<>
                      {p.ativo !== false && <button className="btn btn-primary btn-sm" onClick={() => setModal({ tipo: 'venda', produtoId: p.id })}>Vender</button>}
                      <button className="btn btn-ghost btn-sm" onClick={() => setModal({ tipo: 'produto', produto: p })}>Editar</button>
                    </>} />
                ))}
              </Lista>
            </div>
          )}
          {vendasProdutos.length > 0 && (
            <>
              <div className="section-label">últimas vendas</div>
              <div className="card">
                <Lista rotulo="Últimas vendas de produtos">
                  {vendasProdutos.slice(0, 10).map((v) => (
                    <ItemLista key={v.id} titulo={`${v.quantidade}× ${v.produto_nome}`} selos={!v.pago ? <Selo tom="aviso">a receber</Selo> : null} valor={fmt(valorVenda(v))}
                      meta={<span>{dataBr(v.data)}{v.cliente_id ? ` · ${clienteDe(v.cliente_id)?.nome || ''}` : ''}</span>}
                      acoes={<>
                        {!v.pago && <button className="btn btn-primary btn-sm" onClick={() => salvarVendaPaga(v)}>Recebi</button>}
                        <button className="link-btn" onClick={async () => await confirmar('Apagar esta venda? O produto volta ao estoque.') && removerVendaProduto(v)}>apagar</button>
                      </>} />
                  ))}
                </Lista>
              </div>
            </>
          )}
        </div>
      )}

      {visao === 'relatorio' && <RelatorioAtendimentos store={store} />}
    </div>
  )
}
