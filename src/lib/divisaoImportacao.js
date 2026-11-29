// Dividir uma linha da fatura com outra pessoa NA IMPORTAÇÃO: a compra é criada normalmente (valor cheio, que é o que a fatura cobra)
// e, depois que ela existe, a divisão (Divididos) é registrada para a parte da outra pessoa.
import { valorTotalLinha, valorParcelaLinha } from './importacao.js'
import { opcaoDaLinha } from './parcelamentoImportacao.js'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

// Valor total da compra que será criada para esta linha (a base da divisão): parcela em andamento "só esta" vira uma compra do valor da parcela.
export function totalDaCompraDaLinha(l, modoValor) {
  const k = Number(l.parcela_atual) || 1
  return k > 1 && opcaoDaLinha(l) === 'so_esta' ? r2(valorParcelaLinha(l, modoValor)) : r2(valorTotalLinha(l, modoValor))
}
// Quantas parcelas a compra criada terá (para "R$ por parcela").
export function parcelasDaCompraDaLinha(l) {
  const k = Number(l.parcela_atual) || 1
  return k > 1 && opcaoDaLinha(l) === 'so_esta' ? 1 : Math.max(1, Number(l.parcela_total) || 1)
}

// l.dividirCom = { pessoa, tipo: 'percentual' | 'parcela' | 'total', valor: 'texto numérico' }
//   percentual: % da compra (50 = metade) · parcela: R$ da parte dela em CADA parcela · total: R$ da parte dela no total da compra
// Devolve a divisão pronta para gravar ({ pessoa, modo, valor, parte, total }) ou null se estiver incompleta/inválida.
export function divisaoDaLinha(l, modoValor) {
  const d = l?.dividirCom
  if (!d) return null
  const pessoa = String(d.pessoa || '').trim()
  const v = Number(d.valor)
  if (!pessoa || !(v > 0) || pessoa === l.pessoa) return null
  const total = totalDaCompraDaLinha(l, modoValor)
  if (!(total > 0)) return null
  const n = parcelasDaCompraDaLinha(l)
  let modo, valor
  if (d.tipo === 'percentual') { if (v > 100) return null; modo = 'percentual'; valor = r2(v) } else { modo = 'valor'; valor = r2(d.tipo === 'parcela' ? v * n : v) }
  const parte = modo === 'percentual' ? r2((total * valor) / 100) : valor
  if (parte > total + 0.005) return null
  return { pessoa, modo, valor, parte, total, parcelas: n }
}

// Texto curto de uma regra de divisão: "Mãe 50%", "Mãe R$ 30,00", "Mãe R$ 25,00/parcela".
export function rotuloDivisao(d, fmt) {
  if (!d?.pessoa) return ''
  const v = Number(d.valor)
  if (d.tipo === 'percentual') return `${d.pessoa} ${String(v).replace('.', ',')}%`
  return `${d.pessoa} ${fmt(v)}${d.tipo === 'parcela' ? '/parcela' : ''}`
}

// Quanto cada pessoa paga das divisões marcadas (para o resumo da revisão e da confirmação). `divisoes` = divisaoDaLinha já avaliada.
export function resumoPorPessoa(divisoes) {
  const mapa = new Map()
  for (const d of divisoes) {
    const x = mapa.get(d.pessoa) || { pessoa: d.pessoa, parte: 0, qtd: 0 }
    x.parte = r2(x.parte + d.parte); x.qtd += 1
    mapa.set(d.pessoa, x)
  }
  const lista = [...mapa.values()].sort((a, b) => b.parte - a.parte || a.pessoa.localeCompare(b.pessoa, 'pt-BR'))
  const totalOutros = r2(lista.reduce((t, x) => t + x.parte, 0))
  return { lista, totalOutros, qtd: divisoes.length }
}
