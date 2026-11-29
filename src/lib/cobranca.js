// Mensagem de cobrança das divisões (Divididos): o que uma pessoa ainda deve, pronto para copiar ou mandar pelo WhatsApp.
import { repassesDoMes } from './divisoes.js'
import { addMonths, mesLabel } from './utils.js'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

// Itens pendentes de `pessoa` no mês (e, se pedido, nos meses anteriores ainda em aberto).
// Conta fixa só conta do mês em que a divisão foi criada em diante (antes disso não era devido).
export function pendenciasDaPessoa(d, pessoa, mes, { incluirAnteriores = false, mesesAtras = 24 } = {}) {
  const inicio = incluirAnteriores ? addMonths(mes, -mesesAtras) : mes
  const itens = []
  for (let m = inicio; m <= mes; m = addMonths(m, 1)) {
    for (const i of repassesDoMes(d, m)) {
      if (i.pessoa !== pessoa || i.recebido || !(i.esperado > 0)) continue
      if (i.tipo === 'fixo') { const desde = String(i.divisao.criada_em || '').slice(0, 7); if (desde && m < desde) continue }
      itens.push({ mes: m, descricao: i.descricao, tipo: i.tipo, parcela: i.parcela, valor: r2(i.esperado), observacao: i.divisao.observacao || '' })
    }
  }
  return { itens, total: r2(itens.reduce((t, x) => t + x.valor, 0)) }
}

// Texto da mensagem. `fmt` formata reais (R$ 1.234,56). `pix` é opcional.
export function textoCobranca({ pessoa, mes, itens, total, fmt, pix = '' }) {
  if (!itens.length) return ''
  const meses = [...new Set(itens.map((x) => x.mes))]
  const linha = (x) => `• ${x.descricao}${x.parcela ? ` (parcela ${x.parcela.num}/${x.parcela.total})` : x.tipo === 'fixo' ? ' (conta fixa)' : ''} — ${fmt(x.valor)}`
  const corpo = meses.length === 1
    ? itens.map(linha).join('\n')
    : meses.map((m) => `${mesLabel(m)}:\n${itens.filter((x) => x.mes === m).map(linha).join('\n')}`).join('\n\n')
  const cab = meses.length === 1 ? `Segue o que está pendente em ${mesLabel(meses[0])}:` : `Segue o que está pendente (${mesLabel(meses[0])} a ${mesLabel(meses[meses.length - 1])}):`
  return [`Oi, ${pessoa}! ${cab}`, '', corpo, '', `Total: ${fmt(total)}`, ...(pix.trim() ? ['', `Pix: ${pix.trim()}`] : []), '', 'Qualquer dúvida é só falar. 😊'].join('\n')
}

// Pessoas com algo pendente no mês, da que mais deve para a que menos deve (para escolher quem cobrar).
export function quemCobrar(d, mes, pessoas, opcoes) {
  return pessoas.map((p) => ({ pessoa: p, ...pendenciasDaPessoa(d, p, mes, opcoes) })).filter((x) => x.itens.length).sort((a, b) => b.total - a.total)
}

// Com telefone (só dígitos, com 55) abre a conversa direto; sem telefone, o WhatsApp deixa escolher o contato.
export const linkWhatsapp = (texto, telefone = '') => `https://wa.me/${telefone ? String(telefone).replace(/\D/g, '') : ''}?text=${encodeURIComponent(texto)}`
