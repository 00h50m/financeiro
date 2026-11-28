import { describe, it, expect } from 'vitest'
import { divisaoDaLinha, totalDaCompraDaLinha, parcelasDaCompraDaLinha } from '../divisaoImportacao'

const linha = (o = {}) => ({ data: '2026-10-05', descricao: 'Mercado', valor: '100', pessoa: 'Gi', parcela_atual: '', parcela_total: '', ...o })

describe('dividir linha da fatura com outra pessoa', () => {
  it('50%: ela paga metade da compra', () => {
    expect(divisaoDaLinha(linha({ dividirCom: { pessoa: 'Mãe', tipo: 'percentual', valor: '50' } }), 'parcela')).toMatchObject({ pessoa: 'Mãe', modo: 'percentual', valor: 50, parte: 50, total: 100 })
  })
  it('R$ no total da compra', () => {
    expect(divisaoDaLinha(linha({ dividirCom: { pessoa: 'Mãe', tipo: 'total', valor: '30' } }), 'parcela')).toMatchObject({ modo: 'valor', valor: 30, parte: 30 })
  })
  it('compra parcelada em modo "valor da parcela": total = parcela × nº de parcelas; "R$ por parcela" multiplica pelas parcelas', () => {
    const l = linha({ valor: '100', parcela_atual: '1', parcela_total: '4' })
    expect(totalDaCompraDaLinha(l, 'parcela')).toBe(400)
    expect(parcelasDaCompraDaLinha(l)).toBe(4)
    expect(divisaoDaLinha({ ...l, dividirCom: { pessoa: 'Mãe', tipo: 'parcela', valor: '25' } }, 'parcela')).toMatchObject({ modo: 'valor', valor: 100, parte: 100, total: 400 })
  })
  it('incompleta ou inválida vira null: sem pessoa, sem valor, % acima de 100, parte maior que a compra, dividir com o próprio dono', () => {
    const d = (x) => divisaoDaLinha(linha({ dividirCom: x }), 'parcela')
    expect(d({ pessoa: '', tipo: 'percentual', valor: '50' })).toBeNull()
    expect(d({ pessoa: 'Mãe', tipo: 'percentual', valor: '' })).toBeNull()
    expect(d({ pessoa: 'Mãe', tipo: 'percentual', valor: '120' })).toBeNull()
    expect(d({ pessoa: 'Mãe', tipo: 'total', valor: '150' })).toBeNull()
    expect(d({ pessoa: 'Gi', tipo: 'percentual', valor: '50' })).toBeNull()
    expect(divisaoDaLinha(linha(), 'parcela')).toBeNull()
  })
})
