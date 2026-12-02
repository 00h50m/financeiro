import { describe, it, expect } from 'vitest'
import { prepararLinhas } from '../leituraFatura'

const ctx = { categorias: [{ id: 1, nome: 'Casa', subcategorias: ['Geral'] }], cartoes: [{ id: 'c1', nome: 'Amazon Giovanna', titular: 'Giovanna' }], pessoas: [{ nome: 'Giovanna' }], aliases: [], regras: [], compras: [] }
const reg = (extra = {}) => ({ data: '2026-04-02', descricao: 'Amazon BR', valor: '35.60', categoria: 'Casa', parcela_atual: '8', parcela_total: '10', cartao: 'Amazon Giovanna', observacao: '', ...extra })

describe('coluna opcional "nome" na importação', () => {
  it('usa o nome do CSV como Identificação e mantém a descrição do cartão', () => {
    const { base } = prepararLinhas([reg({ nome: 'Panela Elétrica Midea 6L' })], ctx)
    expect(base[0].identificacao).toBe('Panela Elétrica Midea 6L')
    expect(base[0].identificacaoSugerida).toBe(false)
    expect(base[0].descricao).toBe('Amazon BR')
    expect(base[0].ajusteNome).toBe(true)
  })
  it('sem a coluna, continua funcionando como antes', () => {
    const { base } = prepararLinhas([reg()], ctx)
    expect(base[0].descricao).toBe('Amazon BR')
    expect(base[0].descricaoOriginal).toBe('Amazon BR')
    expect(base[0].ajusteNome).toBeUndefined()
  })

  it('usa a subcategoria do CSV quando ela existe na categoria', () => {
    const c2 = { ...ctx, categorias: [{ id: 1, nome: 'Casa', subcategorias: ['Geral', 'Limpeza'] }] }
    const { base } = prepararLinhas([reg({ subcategoria: 'limpeza' })], c2)
    expect(base[0].subcategoria).toBe('Limpeza')
  })
  it('ignora subcategoria inexistente e cai no padrão', () => {
    const c2 = { ...ctx, categorias: [{ id: 1, nome: 'Casa', subcategorias: ['Geral', 'Limpeza'] }] }
    const { base } = prepararLinhas([reg({ subcategoria: 'Nada a ver' })], c2)
    expect(base[0].subcategoria).toBe('Geral')
  })

  it('usa a pessoa do CSV quando cadastrada', () => {
    const c2 = { ...ctx, pessoas: [{ nome: 'Giovanna' }, { nome: 'Casa' }] }
    const { base } = prepararLinhas([reg({ pessoa: 'casa' })], c2)
    expect(base[0].pessoa).toBe('Casa')
    expect(base[0].pessoaManual).toBe(true)
  })
})
