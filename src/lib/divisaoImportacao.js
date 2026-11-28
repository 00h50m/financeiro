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
