import { chaveConta } from './fixosVersoes.js'
import { rotuloRenda } from './perfil.js'
// Compra tem `descricao` (nome como aparece no cartão) e `identificacao` (o que é, escrito pela usuária).
export const tituloCompra = (c) => c.identificacao || c.descricao
export const subtituloCompra = (c) => (c.identificacao ? c.descricao : '')

export const CORES_PESSOA = ['purple', 'blue', 'green', 'amber', 'red', 'gray']

export const proximaCorPessoa = (pessoas) => CORES_PESSOA[pessoas.length % CORES_PESSOA.length]

// Conta fixa sem pessoa definida é da Casa (de todos). Usa o nome da pessoa "Casa" cadastrada, se houver.
export const nomeCasa = (pessoas = []) => pessoas.find((p) => p.nome.trim().toLowerCase() === 'casa')?.nome || 'Casa'
export const donoDoFixo = (f, pessoas = []) => f.pessoa || nomeCasa(pessoas)

export const corPessoa = (pessoas, nome) => pessoas.find((p) => p.nome === nome)?.cor || 'gray'

const CSS_VAR_COR = { purple: 'var(--purple)', blue: 'var(--blue)', green: 'var(--green)', amber: 'var(--amber)', red: 'var(--red)', gray: 'var(--text3)' }
export const corPessoaCss = (pessoas, nome) => CSS_VAR_COR[corPessoa(pessoas, nome)] || CSS_VAR_COR.gray

export const RENDA_CAMPOS = [
  ['giovanna', rotuloRenda('giovanna', 'Salário Giovanna')],
  ['sabrina', rotuloRenda('sabrina', 'Salário Sabrina')],
  ['extra_sabrina', rotuloRenda('extra_sabrina', 'Extra Sabrina')],
  ['mesada', 'Mesada'],
  ['outros', 'Outros'],
]

const MESES = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

// Modo "ocultar valores" (olhinho): todo valor em reais vira R$ ••••. A tela é remontada ao alternar (ver App.jsx).
export const MASCARA_VALOR = 'R$ ••••'
let valoresOcultosAgora = false
export const definirValoresOcultos = (b) => { valoresOcultosAgora = !!b }
export const valoresOcultos = () => valoresOcultosAgora

export const fmt = (v) => {
  if (valoresOcultosAgora) return MASCARA_VALOR
  const n = Number(v || 0)
  const valor = Math.abs(n) < 0.005 ? 0 : n // evita "R$ -0,00" (sobra de arredondamento)
  return 'R$ ' + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export const fmtK = (v) => {
  if (valoresOcultosAgora) return MASCARA_VALOR
  const n = Number(v || 0)
  return (n < 0 ? '-R$ ' : 'R$ ') + Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

export const mesLabel = (ym) => {
  if (!ym) return ''
  const [y, m] = ym.split('-')
  return MESES[parseInt(m) - 1] + '/' + y.slice(2)
}

// Mês atual no fuso de Brasília (o mesmo que o bot usa), não no fuso do navegador.
export const nowYM = () => hojeSP().slice(0, 7)

export const addMonths = (ym, n) => {
  let [y, m] = ym.split('-').map(Number)
  m += n
  while (m > 12) { m -= 12; y++ }
  while (m < 1) { m += 12; y-- }
  return y + '-' + String(m).padStart(2, '0')
}

export const calcMesInicio = (dataCompra, cartao) => {
  dataCompra = String(dataCompra).slice(0, 10) // aceita "2026-10-05" e "2026-10-05T12:00:00"
  if (!cartao?.fechamento) return dataCompra.slice(0, 7)
  const d = new Date(dataCompra + 'T12:00:00')
  const dia = d.getDate()
  const fech = parseInt(cartao.fechamento)
  let y = d.getFullYear(), m = d.getMonth() + 1
  if (dia > fech) { m++; if (m > 12) { m = 1; y++ } }
  return y + '-' + String(m).padStart(2, '0')
}

// Valor das parcelas "normais" de uma compra (a última pode diferir em centavos). É o que as telas mostram.
export const valorParcelaBase = (compra) =>
  Math.round((Number(compra.valor_total) / (Number(compra.parcelas) || 1)) * 100) / 100

// Fatura onde cai a 1ª parcela: a escolhida na compra (fatura_mes), se houver cartão; senão, pelo fechamento do cartão.
export const mesDaFatura = (compra, cartao) =>
  cartao && /^\d{4}-(0[1-9]|1[0-2])$/.test(compra.fatura_mes || '') ? compra.fatura_mes : calcMesInicio(compra.data_compra, cartao)

export const gerarParcelas = (compra, cartoes) => {
  const cartao = cartoes.find(c => c.id === compra.cartao_id)
  const mesInicio = mesDaFatura(compra, cartao)
  const total = Number(compra.parcelas) || 1
  // Centavos: as primeiras parcelas arredondam e a última fecha a conta (100 em 3x = 33,33 + 33,33 + 33,34).
  const valorTotal = Number(compra.valor_total)
  const valorParc = valorParcelaBase(compra)
  const valoresDefinidos = Array.isArray(compra._valoresParcelas) && compra._valoresParcelas.length === total ? compra._valoresParcelas : null // compra com divisão de só algumas parcelas (ver divisoes.js)
  return Array.from({ length: total }, (_, i) => ({
    mes: addMonths(mesInicio, i),
    valor: valoresDefinidos ? valoresDefinidos[i] : i === total - 1 ? Math.round((valorTotal - valorParc * (total - 1)) * 100) / 100 : valorParc,
    num: i + 1,
    total,
  }))
}

export const totalRenda = (r) =>
  RENDA_CAMPOS.reduce((s, [k]) => s + Number(r?.[k] || 0), 0)
// Só o que foi digitado em Renda (sem as aulas particulares, que o app soma sozinho em extra_sabrina).
export const rendaDigitada = (r) => totalRenda(r) - Number(r?.extra_aulas || 0)

// Contas fixas que contam como ativas em um mês (respeita o mês de início e o de término).
// Conta de valor variável: usa o valor real informado para aquele mês (f.valores[mes]); sem ele, a estimativa (f.valor)
// e `estimado: true`. Cada mês é independente: informar um mês não mexe nos outros.
// Se a mesma conta (nome, dono e cartão) aparece em mais de uma versão no mesmo mês — acontece quando uma edição criou
// cópias —, só UMA conta: a que começou por último (empate: a mais recente). Assim o total nunca conta a conta duas vezes.
export const fixosAtivos = (fixos, mes) => {
  const vigentes = fixos
    .filter((f) => f.ativo && (!f.mes_inicio || f.mes_inicio <= mes) && (!f.mes_fim || f.mes_fim >= mes))
    .map((f) => {
      const real = f.valores?.[mes]
      // a cópia continua levando os valores reais de todos os meses (não enumerável: não vai para backup nem gravação)
      const comValores = (o) => (f.valores ? Object.defineProperty(o, 'valores', { value: f.valores, enumerable: false }) : o)
      if (real != null) return comValores({ ...f, valor: Number(real), estimado: false })
      return f.variavel ? comValores({ ...f, estimado: true }) : f
    })
  const escolhida = new Map()
  vigentes.forEach((f, i) => {
    const k = chaveConta(f)
    const atual = escolhida.get(k)
    if (!atual || (f.mes_inicio || '') >= (atual.f.mes_inicio || '')) escolhida.set(k, { f, i })
  })
  return vigentes.filter((f, i) => escolhida.get(chaveConta(f)).i === i)
}

// Gastos do mês agrupados por categoria: parcela do mês de cada compra + contas fixas categorizadas.
// Retorna { [categoria]: { total, itens: [{ nome, sub, valor, origem, detalhe }] } }.
export const gastosPorCategoria = (compras, cartoes, fixos, mes) => {
  const mapa = {}
  const garantir = (categoriaBruta) => {
    const categoria = categoriaBruta || 'Sem categoria'
    if (!mapa[categoria]) mapa[categoria] = { total: 0, itens: [] }
    return mapa[categoria]
  }
  compras.forEach((c) => {
    const p = gerarParcelas(c, cartoes).find((x) => x.mes === mes)
    if (!p || !p.valor) return
    const cat = garantir(c.categoria)
    cat.total += p.valor
    cat.itens.push({
      nome: tituloCompra(c),
      sub: c.subcategoria,
      valor: p.valor,
      origem: cartoes.find((x) => x.id === c.cartao_id)?.nome || 'Sem cartão',
      detalhe: p.total > 1 ? `parcela ${p.num}/${p.total}` : 'à vista',
    })
  })
  fixosAtivos(fixos, mes).forEach((f) => {
    const cat = garantir(f.categoria) // fixo sem categoria cai em "Sem categoria" (assim as categorias fecham com o total)
    cat.total += Number(f.valor)
    cat.itens.push({ nome: f.nome, sub: f.subcategoria, valor: Number(f.valor), origem: 'Conta fixa', detalhe: f.dia_vencimento ? `vence dia ${f.dia_vencimento}` : '' })
  })
  return mapa
}

// Situação de uma categoria frente ao teto: 'sem' | 'ok' | 'perto' | 'estourou'.
export const statusTeto = (gasto, teto) => {
  if (!teto) return 'sem'
  const pct = gasto / teto
  return pct > 1 ? 'estourou' : pct >= 0.8 ? 'perto' : 'ok'
}

// Quanto do limite de um cartão está ocupado em `mes`: parcelas do mês atual e dos meses seguintes
// com fatura ainda não paga, mais faturas de meses anteriores registradas e não pagas.
// Meses passados sem fatura registrada NÃO entram na conta (não há como saber se foram pagos) e vêm
// separados em `semInformacao`, para a tela poder avisar.
// `fixos`: contas fixas pagas neste cartão (fixos.cartao_id) também ocupam limite no mês, enquanto a fatura do mês não foi paga.
export const limiteUsado = (cartaoId, compras, cartoes, faturas, mes, fixos = []) => {
  const faturaDe = (m) => faturas.find((f) => f.cartao_id === cartaoId && f.mes === m)
  let atual = 0
  let futuro = 0
  let semInformacao = 0
  compras.forEach((c) => {
    if (c.cartao_id !== cartaoId) return
    gerarParcelas(c, cartoes).forEach((p) => {
      const fat = faturaDe(p.mes)
      if (p.mes > mes) { if (!fat?.pago) futuro += p.valor }
      else if (p.mes === mes) { if (!fat?.pago) atual += p.valor }
      else if (fat) { if (!fat.pago) atual += p.valor }
      else semInformacao += p.valor
    })
  })
  if (!faturaDe(mes)?.pago) {
    fixosAtivos(fixos, mes).filter((f) => f.cartao_id === cartaoId).forEach((f) => { atual += Number(f.valor) })
  }
  return { atual, futuro, usado: atual + futuro, semInformacao }
}

// Data de hoje (YYYY-MM-DD) no fuso de Brasília. `new Date().toISOString()` usa UTC e,
// depois das 21h, já devolveria o dia seguinte.
export const hojeSP = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
