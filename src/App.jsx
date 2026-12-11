import { useState, useEffect, useMemo, Fragment, lazy, Suspense } from 'react'
import { definirValoresOcultos } from './lib/utils'
import { useStore } from './lib/useStore'
import { ativarAcessibilidadeModais } from './lib/acessibilidadeModais'
import { ativarRotulosAcessiveis } from './lib/acessibilidadeRotulos'
const Inicio = lazy(() => import('./components/Inicio'))
const Analises = lazy(() => import('./components/Analises'))
const Inbox = lazy(() => import('./components/Inbox'))
const Compras = lazy(() => import('./components/Compras'))
const Parcelamentos = lazy(() => import('./components/Parcelamentos'))
const Faturas = lazy(() => import('./components/Faturas'))
const Pagamentos = lazy(() => import('./components/Pagamentos'))
const Assistente = lazy(() => import('./components/importacao/Assistente'))
const Renda = lazy(() => import('./components/Renda'))
const Cenario = lazy(() => import('./components/Cenario'))
const PlanoDividas = lazy(() => import('./components/PlanoDividas'))
const MeuPlano = lazy(() => import('./components/MeuPlano'))
const Atendimentos = lazy(() => import('./components/Atendimentos'))
const Aulas = lazy(() => import('./components/Aulas'))
const Fixos = lazy(() => import('./components/Fixos'))
const Simulador = lazy(() => import('./components/Simulador'))
const Emprestimos = lazy(() => import('./components/Emprestimos'))
import AvisoNovaVersao, { versaoDoApp } from './components/AvisoNovaVersao'
import DialogoGlobal from './components/ui/DialogoGlobal'
import ErroDeTela from './components/ui/ErroDeTela'
import { useOnline } from './lib/useOnline'
const Cartoes = lazy(() => import('./components/Cartoes'))
const Categorias = lazy(() => import('./components/Categorias'))
const Pessoas = lazy(() => import('./components/Pessoas'))
const Automacoes = lazy(() => import('./components/Automacoes'))
const Backup = lazy(() => import('./components/Backup'))
const Configuracoes = lazy(() => import('./components/Configuracoes'))
const Orcamento = lazy(() => import('./components/Orcamento'))
const Divididos = lazy(() => import('./components/Divididos'))
const Reserva = lazy(() => import('./components/Reserva'))
const Regras = lazy(() => import('./components/Regras'))
const Busca = lazy(() => import('./components/Busca'))
const Metas = lazy(() => import('./components/Metas'))
const Fechamento = lazy(() => import('./components/Fechamento'))
import Login from './components/Login'
import { Marca, Nome } from './components/Marca'
import { sb } from './lib/supabase'
import { perfil } from './lib/perfil'
import { InicioContext } from './lib/InicioContext'
import { useVoltar } from './lib/useVoltar'
import { grupoDaAba, areasVisiveis, areaDaAba, hashDaRota, rotaDoHash, rotaInicial, resolverRota, destinoDaArea, atalhoDaArea, ATALHOS, lerLembradas } from './lib/navegacao'

const ICONES = {
  olho: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  olhoOff: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94 M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19 M14.12 14.12a3 3 0 1 1-4.24-4.24 M1 1l22 22',
  movimentacoes: 'M17 1l4 4-4 4 M3 11V9a4 4 0 0 1 4-4h14 M7 23l-4-4 4-4 M21 13v2a4 4 0 0 1-4 4H3',
  planejamento: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  analises: 'M18 20V10 M12 20V4 M6 20v-6',
  mais: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z M19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z M5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  inicio: 'M3 11l9-8 9 8 M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10',
  dashboard: 'M3 3h7v9H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 16h7v5H3z',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2 M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  compras: 'M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z M3 6h18 M16 10a4 4 0 0 1-8 0',
  parcelamentos: 'M12 2l10 5-10 5-10-5z M2 17l10 5 10-5 M2 12l10 5 10-5',
  faturas: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8',
  pagamentos: 'M22 11.08V12a10 10 0 1 1-5.93-9.14 M22 4L12 14.01l-3-3',
  importar: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12',
  renda: 'M23 6l-9.5 9.5-5-5L1 18 M17 6h6v6',
  fixos: 'M17 1l4 4-4 4 M3 11V9a4 4 0 0 1 4-4h14 M7 23l-4-4 4-4 M21 13v2a4 4 0 0 1-4 4H3',
  graficos: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
  emprestimos: 'M3 10l9-6 9 6 M5 10v8 M9 10v8 M15 10v8 M19 10v8 M3 21h18 M12 14h.01',
  simulador: 'M4 2h16v20H4z M8 6h8 M8 10h.01 M12 10h.01 M16 10h.01 M8 14h.01 M12 14h.01 M16 14h.01 M8 18h8',
  cartoes: 'M1 4h22v16H1z M1 10h22',
  categorias: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z M7 7h.01',
  automacoes: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  porpessoa: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6.2 19.2a6.5 6.5 0 0 1 11.6 0',
  pessoas: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  menu: 'M3 12h18 M3 6h18 M3 18h18',
  fechar: 'M18 6L6 18 M6 6l12 12',
  recolher: 'M15 18l-6-6 6-6',
  seta: 'M6 9l6 6 6-6',
  reserva: 'M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z M9 12l2 2 4-4',
  orcamento: 'M12 2a10 10 0 1 0 10 10H12z M14 2.5V10h7.5A10 10 0 0 0 14 2.5z',
  busca: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35',
  calendario: 'M19 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z M16 2v4 M8 2v4 M3 10h18 M8 14h.01 M12 14h.01 M16 14h.01 M8 18h.01 M12 18h.01',
  regras: 'M12 20h9 M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
  evolucao: 'M3 3v18h18 M7 14l4-4 4 4 5-6',
  metas: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  fechamento: 'M19 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z M16 2v4 M8 2v4 M3 10h18 M9 16l2 2 4-4',
  divididos: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M20 8v6 M23 11h-6',
  cenario: 'M5 12h13 M13 6l6 6-6 6 M3 5v14',
  dividas: 'M12 2v20 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
  meuplano: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z M4 22v-7',
  atendimentos: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M16 11l2 2 4-4',
  aulas: 'M22 10L12 5 2 10l10 5 10-5z M6 12v5c3 3 9 3 12 0v-5 M22 10v6',
  config: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  backup: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3',
  sair: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9',
}

function Icone({ nome, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONES[nome]} />
    </svg>
  )
}

// Telas e seus nomes. O agrupamento em áreas (Início, Movimentações, Cartões, Planejamento, Análises, Mais) está em lib/navegacao.js.
const TELAS = {
  inicio: { label: 'Início', Component: Inicio },
  analises: { label: 'Análises', Component: Analises },
  busca: { label: 'Buscar', Component: Busca },
  inbox: { label: 'Inbox', Component: Inbox },
  compras: { label: 'Compras', Component: Compras },
  parcelamentos: { label: 'Parcelamentos', Component: Parcelamentos },
  faturas: { label: 'Faturas', Component: Faturas },
  pagamentos: { label: 'Pagamentos', Component: Pagamentos },
  divididos: { label: 'Divididos', Component: Divididos },
  importar: { label: 'Importar fatura', Component: Assistente },
  meuplano: { label: 'Meu plano', Component: MeuPlano },
  renda: { label: 'Renda', Component: Renda },
  aulas: { label: 'Aulas particulares', Component: Aulas },
  atendimentos: { label: 'Atendimentos', Component: Atendimentos },
  cenario: { label: 'E se eu adiar?', Component: Cenario },
  dividas: { label: 'Plano de dívidas', Component: PlanoDividas },
  fixos: { label: 'Contas fixas', Component: Fixos },
  orcamento: { label: 'Orçamento', Component: Orcamento },
  fechamento: { label: 'Fechamento', Component: Fechamento },
  metas: { label: 'Metas', Component: Metas },
  reserva: { label: 'Reserva', Component: Reserva },
  simulador: { label: 'Simulador', Component: Simulador },
  emprestimos: { label: 'Empréstimos', Component: Emprestimos },
  cartoes: { label: 'Cartões', Component: Cartoes },
  categorias: { label: 'Categorias', Component: Categorias },
  pessoas: { label: 'Pessoas', Component: Pessoas },
  regras: { label: 'Regras aprendidas', Component: Regras },
  automacoes: { label: 'Automações', Component: Automacoes },
  config: { label: 'Configurações', Component: Configuracoes },
  backup: { label: 'Backup', Component: Backup },
}

// O perfil da instalação pode esconder telas (ex.: esteticista não tem Aulas particulares).
const AREAS_DO_PERFIL = areasVisiveis(perfil.abasOcultas)
const GRUPOS = AREAS_DO_PERFIL.map((a) => { const sub = grupoDaAba(a); return { id: a.id, titulo: a.titulo, abas: a.abas.map((id) => ({ id, ...TELAS[id], subgrupo: sub[id] || null })) } })
const ABAS = GRUPOS.flatMap((g) => g.abas)
const IDS_ABAS = ABAS.map((a) => a.id)

function lerLocal(chave, padrao) {
  try { return localStorage.getItem(chave) ?? padrao } catch { return padrao }
}
function gravarLocal(chave, valor) {
  try { localStorage.setItem(chave, valor) } catch { /* sem armazenamento: segue sem lembrar */ }
}

// Controla a sessão: o useStore (e portanto qualquer leitura no banco) só roda depois do login.
export default function App() {
  const [sessao, setSessao] = useState(undefined) // undefined = verificando

  useEffect(() => ativarAcessibilidadeModais(), [])
  useEffect(() => ativarRotulosAcessiveis(), [])

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSessao(data.session)).catch(() => setSessao(null)) // erro ao ler a sessão: cai no login em vez de girar para sempre
    const { data } = sb.auth.onAuthStateChange((_evento, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (sessao === undefined) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    )
  }
  if (!sessao) return <Login />
  return <AppLogado email={sessao.user.email} />
}

function AppLogado({ email }) {
  const rotaDeAbertura = useMemo(() => rotaInicial({ hash: typeof window !== 'undefined' ? window.location.hash : '', salva: lerLocal('aba', 'inicio'), validas: IDS_ABAS }), [])
  const [aba, setAba] = useState(rotaDeAbertura.aba)
  const [sub, setSub] = useState(rotaDeAbertura.sub) // aba interna da tela (ex.: Análises > Evolução)
  const [lembradas, setLembradas] = useState(() => lerLembradas(lerLocal('aba_por_area', '{}'))) // última tela usada em cada área
  const [recolhida, setRecolhida] = useState(() => lerLocal('sidebar_recolhida', '0') === '1')
  const [menuAberto, setMenuAberto] = useState(false)
  const [gruposFechados, setGruposFechados] = useState(() => {
    try { const v = JSON.parse(lerLocal('grupos_fechados', '[]')); return Array.isArray(v) ? v : [] } catch { return [] }
  })
  // olhinho: esconde todos os valores em reais (como nos apps de banco); lembra a escolha neste aparelho
  const [oculto, setOculto] = useState(() => { const o = lerLocal('ocultar_valores', '0') === '1'; definirValoresOcultos(o); return o })
  const alternarOculto = () => setOculto((o) => { const n = !o; definirValoresOcultos(n); gravarLocal('ocultar_valores', n ? '1' : '0'); return n })
  const store = useStore(email)
  const online = useOnline()

  useEffect(() => { gravarLocal('aba', aba) }, [aba])
  useEffect(() => {
    const area = areaDaAba(aba, AREAS_DO_PERFIL)
    if (area) setLembradas((l) => (l[area.id] === aba ? l : { ...l, [area.id]: aba }))
  }, [aba])
  useEffect(() => { gravarLocal('aba_por_area', JSON.stringify(lembradas)) }, [lembradas])
  useEffect(() => { // link direto ou endereço digitado (#/faturas) com o app já aberto
    const aoMudar = () => { const r = rotaDoHash(window.location.hash, IDS_ABAS); if (r) { setAba(r.aba); setSub(r.sub) } }
    window.addEventListener('hashchange', aoMudar)
    return () => window.removeEventListener('hashchange', aoMudar)
  }, [])
  useEffect(() => { gravarLocal('grupos_fechados', JSON.stringify(gruposFechados)) }, [gruposFechados])
  const alternarGrupo = (titulo) => setGruposFechados((f) => (f.includes(titulo) ? f.filter((t) => t !== titulo) : [...f, titulo]))
  useEffect(() => { gravarLocal('sidebar_recolhida', recolhida ? '1' : '0') }, [recolhida])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setMenuAberto(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useVoltar({ aba, sub, setAba: (id, novaSub) => { setAba(id); setSub(novaSub || null) }, menuAberto, fecharMenu: () => setMenuAberto(false) })

  function irPara(id, subDesejada = null) {
    const r = resolverRota(id, subDesejada) // ids antigos (dashboard, graficos, calendario…) levam à aba certa
    if (r.aba !== aba || r.sub !== sub) history.pushState({ aba: r.aba, sub: r.sub }, '', hashDaRota(r.aba, r.sub)) // o botão voltar do celular volta para a tela anterior; o endereço vira #/tela
    setAba(r.aba)
    setSub(r.sub)
    setMenuAberto(false)
    window.scrollTo({ top: 0 })
  }
  // trocar de aba dentro da tela (Análises, Pagamentos): troca o endereço sem empilhar histórico
  function mudarSub(nova) {
    setSub(nova)
    history.replaceState({ aba, sub: nova }, '', hashDaRota(aba, nova))
  }

  if (store.loading) {
    return (
      <div className="loading" role="status" aria-live="polite">
        <div className="skeleton-tela">
          <div className="skeleton" style={{ height: 22, width: '40%' }} />
          <div className="skeleton-grade">
            <div className="skeleton" style={{ height: 70 }} /><div className="skeleton" style={{ height: 70 }} />
            <div className="skeleton" style={{ height: 70 }} /><div className="skeleton" style={{ height: 70 }} />
          </div>
          <div className="skeleton" style={{ height: 160 }} />
          <span style={{ fontSize: 12 }}>Conectando ao banco de dados...</span>
        </div>
      </div>
    )
  }

  if (store.error) {
    return (
      <div style={{ padding: 32, color: 'var(--red)', fontSize: 14 }}>
        <div style={{ fontWeight: 500, marginBottom: 8 }}>Não consegui carregar seus dados</div>
        <div style={{ color: 'var(--text2)', fontSize: 13, whiteSpace: 'pre-line' }}>{store.error}</div>
        <button className="btn btn-ghost" style={{ marginTop: 16 }} onClick={() => store.loadAll()}>
          Tentar novamente
        </button>
        {/* Sessão expirada ou usuário removido: sem isto só dava para repetir o mesmo erro. */}
        <button className="btn btn-ghost" style={{ marginTop: 16, marginLeft: 8 }} onClick={() => sb.auth.signOut()}>
          Sair
        </button>
      </div>
    )
  }

  const pendentesInbox = store.eventos.filter((e) => e.status === 'pendente' || e.status === 'aguardando_dados').length
  const atual = ABAS.find((a) => a.id === aba) || ABAS[0] // aba escondida pelo perfil cai no Início
  const { Component } = atual
  const areaAtual = areaDaAba(aba, AREAS_DO_PERFIL)
  const subgrupos = areaAtual ? grupoDaAba(areaAtual) : {}
  const atalhoAtivo = atalhoDaArea(areaAtual?.id)
  const sync = !online ? 'error' : store.syncState === 'syncing' ? 'syncing' : store.syncState === 'error' ? 'error' : ''
  const syncTexto = !online ? 'Sem conexão' : store.syncState === 'ok' ? 'Sincronizado' : store.syncState === 'syncing' ? 'Salvando...' : 'Erro ao sincronizar'

  return (
    <InicioContext.Provider value={store.inicioApp}>
    <div className={`app ${recolhida ? 'sidebar-recolhida' : ''}`}>
      {menuAberto && <div className="sidebar-backdrop" onClick={() => setMenuAberto(false)} />}

      <aside className={`sidebar ${menuAberto ? 'aberta' : ''}`} aria-label="Navegação principal">
        <div className="sidebar-topo">
          <span className="sidebar-logo"><Marca size={28} /><Nome /></span>
          <button className="icon-btn sidebar-fechar" onClick={() => setMenuAberto(false)} aria-label="Fechar menu">
            <Icone nome="fechar" />
          </button>
        </div>

        <nav className="sidebar-nav">
          {GRUPOS.map((g) => {
            // Grupo recolhido esconde os itens, menos a aba em que você está (para não se perder). Menu só de ícones nunca recolhe.
            const fechado = !recolhida && gruposFechados.includes(g.titulo)
            const itens = fechado ? g.abas.filter((a) => a.id === aba) : g.abas
            return (
              <div key={g.titulo} className={`sidebar-grupo ${fechado ? 'fechado' : ''}`}>
                <button
                  className="sidebar-grupo-titulo"
                  onClick={() => alternarGrupo(g.titulo)}
                  aria-expanded={!fechado}
                  title={fechado ? `Mostrar ${g.titulo}` : `Recolher ${g.titulo}`}
                >
                  <span>{g.titulo}</span>
                  <span className="sidebar-grupo-seta"><Icone nome="seta" size={12} /></span>
                </button>
                {itens.map((a, i) => (
                  <Fragment key={a.id}>
                  {a.subgrupo && a.subgrupo !== itens[i - 1]?.subgrupo && <div className="sidebar-subgrupo">{a.subgrupo}</div>}
                  <button
                    className={`sidebar-item ${aba === a.id ? 'ativo' : ''}`}
                    onClick={() => irPara(a.id)}
                    title={a.label}
                    aria-current={aba === a.id ? 'page' : undefined}
                  >
                    <Icone nome={a.id} />
                    <span className="sidebar-item-label">{a.label}</span>
                    {a.id === 'inbox' && pendentesInbox > 0 && (
                      <span className="sidebar-badge" aria-label={`${pendentesInbox} pendentes`}>{pendentesInbox}</span>
                    )}
                  </button>
                  </Fragment>
                ))}
              </div>
            )
          })}
        </nav>

        <div className="sidebar-rodape">
        {versaoDoApp && <div className="sidebar-item-label" style={{ fontSize: 10, color: 'var(--text3)', padding: '0 12px 4px' }} title="Número da versão que está rodando neste aparelho">versão {versaoDoApp}</div>}
        <button className="sidebar-recolher sidebar-sair" onClick={() => sb.auth.signOut()} title={`Sair (${email})`}>
          <Icone nome="sair" />
          <span className="sidebar-item-label">Sair <span className="sidebar-email">{email}</span></span>
        </button>
        <button
          className="sidebar-recolher"
          onClick={() => setRecolhida((r) => !r)}
          title={recolhida ? 'Expandir menu' : 'Recolher menu'}
        >
          <span style={{ display: 'inline-flex', transform: recolhida ? 'rotate(180deg)' : 'none' }}>
            <Icone nome="recolher" />
          </span>
          <span className="sidebar-item-label">Recolher menu</span>
        </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn topbar-menu" onClick={() => setMenuAberto(true)} aria-label="Abrir menu">
            <Icone nome="menu" size={20} />
          </button>
          <h1 className="topbar-titulo">{atual.label}</h1>
          <button type="button" className="icon-btn topbar-olho" onClick={alternarOculto} aria-pressed={oculto} aria-label={oculto ? 'Mostrar valores' : 'Ocultar valores'} title={oculto ? 'Mostrar valores' : 'Ocultar valores'}>
            <Icone nome={oculto ? 'olhoOff' : 'olho'} size={20} />
          </button>
          <div className="topbar-sync" title={syncTexto}>
            <span className="topbar-sync-texto">{syncTexto}</span>
            <div className={`sync-dot ${sync}`} />
          </div>
        </header>
        {!online && <div className="offline-aviso" role="alert"><b>Sem conexão.</b> O que você alterar agora pode não ser salvo. O app volta ao normal sozinho quando a internet voltar.</div>}
        {areaAtual && areaAtual.abas.length > 1 && (
          <nav className="subnav" aria-label={`Telas de ${areaAtual.titulo}`}>
            {areaAtual.abas.map((id, i) => (
              <Fragment key={id}>
              {subgrupos[id] && subgrupos[id] !== subgrupos[areaAtual.abas[i - 1]] && <span className="subnav-grupo">{subgrupos[id]}</span>}
              <button type="button" className={`subnav-item ${aba === id ? 'ativo' : ''}`} onClick={() => irPara(id)} aria-current={aba === id ? 'page' : undefined}>
                {TELAS[id].label}
                {id === 'inbox' && pendentesInbox > 0 && <span className="subnav-badge" aria-label={`${pendentesInbox} pendentes`}>{pendentesInbox}</span>}
              </button>
              </Fragment>
            ))}
          </nav>
        )}
        <ErroDeTela key={`${aba}-${oculto ? 'o' : 'v'}`}>
        <Suspense fallback={<div className="page" role="status" aria-label="Carregando a tela"><div className="skeleton" style={{ height: 22, width: '40%', marginBottom: 14 }} /><div className="skeleton" style={{ height: 120 }} /></div>}>
          <Component store={store} irPara={irPara} sub={sub} aoMudarSub={mudarSub} />
        </Suspense>
        </ErroDeTela>
      </div>

      <AvisoNovaVersao />
      <DialogoGlobal />

      {(store.desfazivel || store.aviso) && (
        <div className="toast-area" role="status" aria-live="polite">
          {store.aviso && <div className={`toast toast-${store.aviso.tipo}`}>{store.aviso.texto}</div>}
          {store.desfazivel && (
            <div className="toast">
              <span>{store.desfazivel.rotulo}</span>
              <button className="btn btn-primary btn-sm" onClick={store.desfazerExclusao}>Desfazer</button>
              <button className="btn btn-ghost btn-sm" onClick={store.dispensarDesfazer} aria-label="Dispensar">×</button>
            </div>
          )}
        </div>
      )}

      <nav className="bottom-nav" aria-label="Áreas do app">
        {ATALHOS.map((id) => {
          const mais = id === 'mais'
          const area = AREAS_DO_PERFIL.find((a) => a.id === id)
          if (!mais && !area) return null
          const rotulo = mais ? 'Mais' : area.titulo
          const emAberto = id === 'movimentacoes' ? pendentesInbox : 0
          return (
            <button key={id} type="button" className={atalhoAtivo === id ? 'ativo' : ''} onClick={() => (mais ? setMenuAberto(true) : irPara(destinoDaArea(area, lembradas)))} aria-current={atalhoAtivo === id ? 'page' : undefined} aria-label={mais ? 'Abrir menu completo' : undefined}>
              <Icone nome={id} size={20} />
              <span>{rotulo}</span>
              {emAberto > 0 && <span className="bottom-nav-badge" aria-label={`${emAberto} pendentes no Inbox`}>{emAberto}</span>}
            </button>
          )
        })}
      </nav>
    </div>
    </InicioContext.Provider>
  )
}
