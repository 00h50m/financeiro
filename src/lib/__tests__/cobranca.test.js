import { describe, it, expect } from 'vitest'
import { pendenciasDaPessoa, textoCobranca, quemCobrar, linkWhatsapp } from '../cobranca'

const fmt = (n) => `R$ ${n.toFixed(2).replace('.', ',')}`
const compra = (o) => ({ id: 'k1', descricao: 'Roldão Jundiaí', parcelas: 1, cartao_id: null, pessoa: 'Gi', categoria: 'X', data_compra: '2026-11-05', valor_total: 100, ...o })
const divisao = (o) => ({ id: 'd1', tipo: 'compra', ref_id: 'k1', pessoa: 'Mãe', modo: 'valor', valor: 40, ...o })
const base = (extra = {}) => ({ cartoes: [], fixos: [], compras: [], divisoes: [], divisoesRepasses: [], ...extra })
const fixo = { id: 'f1', nome: 'Convênio', valor: 470, dia_vencimento: 5, ativo: true, categoria: 'Saúde', mes_inicio: '2025-01' }

describe('mensagem de cobrança', () => {
  const d = base({
    compras: [compra(), compra({ id: 'k2', descricao: 'Mercado', parcelas: 3, valor_total: 300, data_compra: '2026-10-10' })],
    fixos: [fixo],
    divisoes: [divisao(), divisao({ id: 'd2', ref_id: 'k2', modo: 'percentual', valor: 50 }), divisao({ id: 'd3', tipo: 'fixo', ref_id: 'f1', modo: 'valor', valor: 470, criada_em: '2026-10-01T10:00:00Z' }), divisao({ id: 'd4', pessoa: 'Rose', ref_id: 'k1', valor: 10 })],
  })
  it('lista só o pendente da pessoa no mês, com parcela e conta fixa', () => {
    const r = pendenciasDaPessoa(d, 'Mãe', '2026-11')
    expect(r.itens.map((x) => x.descricao).sort()).toEqual(['Convênio', 'Mercado', 'Roldão Jundiaí'])
    expect(r.itens.find((x) => x.descricao === 'Mercado').parcela).toMatchObject({ total: 3 })
    expect(r.total).toBeCloseTo(40 + 50 + 470, 2)
  })
  it('o que já foi recebido não entra', () => {
    const dd = { ...d, divisoesRepasses: [{ divisao_id: 'd1', mes: '2026-11', valor_recebido: 40, recebido_em: '2026-11-10' }] }
    expect(pendenciasDaPessoa(dd, 'Mãe', '2026-11').itens.map((x) => x.descricao)).not.toContain('Roldão Jundiaí')
  })
  it('meses anteriores só com a opção; conta fixa só desde que a divisão foi criada', () => {
    const so = pendenciasDaPessoa(d, 'Mãe', '2026-11')
    const com = pendenciasDaPessoa(d, 'Mãe', '2026-11', { incluirAnteriores: true })
    expect(com.itens.length).toBeGreaterThan(so.itens.length)
    expect(com.itens.filter((x) => x.descricao === 'Convênio').map((x) => x.mes)).toEqual(['2026-10', '2026-11']) // criada em outubro
  })
  it('texto: saudação, itens, total e Pix opcional; vazio sem pendência', () => {
    const r = pendenciasDaPessoa(d, 'Rose', '2026-11')
    const t = textoCobranca({ pessoa: 'Rose', mes: '2026-11', ...r, fmt, pix: 'rose@pix.com' })
    expect(t).toContain('Oi, Rose! Segue o que está pendente em Nov/26:')
    expect(t).toContain('• Roldão Jundiaí — R$ 10,00')
    expect(t).toContain('Total: R$ 10,00')
    expect(t).toContain('Pix: rose@pix.com')
    expect(textoCobranca({ pessoa: 'Zé', mes: '2026-11', itens: [], total: 0, fmt })).toBe('')
  })
  it('vários meses agrupam por mês; quem cobrar ordena por valor; link do WhatsApp codifica o texto', () => {
    const r = pendenciasDaPessoa(d, 'Mãe', '2026-11', { incluirAnteriores: true })
    const t = textoCobranca({ pessoa: 'Mãe', mes: '2026-11', ...r, fmt })
    expect(t).toMatch(/Out\/26:\n/)
    expect(t).toMatch(/Nov\/26:\n/)
    expect(quemCobrar(d, '2026-11', ['Rose', 'Mãe', 'Vó']).map((x) => x.pessoa)).toEqual(['Mãe', 'Rose'])
    expect(linkWhatsapp('Oi & tchau')).toBe('https://wa.me/?text=Oi%20%26%20tchau')
  })
})

import { normalizarTelefone, formatarTelefone } from '../telefone'
describe('telefone das pessoas', () => {
  it('normaliza formatos brasileiros para só dígitos com 55', () => {
    expect(normalizarTelefone('(11) 91234-5678')).toBe('5511912345678')
    expect(normalizarTelefone('11 91234 5678')).toBe('5511912345678')
    expect(normalizarTelefone('+55 11 91234-5678')).toBe('5511912345678')
    expect(normalizarTelefone('5511912345678')).toBe('5511912345678')
    expect(normalizarTelefone('(21) 2345-6789')).toBe('552123456789') // fixo
  })
  it('recusa número inválido, vazio ou de outro país', () => {
    expect(normalizarTelefone('')).toBeNull()
    expect(normalizarTelefone('12345')).toBeNull()
    expect(normalizarTelefone('(05) 91234-5678')).toBeNull() // DDD inexistente
    expect(normalizarTelefone('+1 415 555 2671')).toBeNull()
    expect(normalizarTelefone('abc')).toBeNull()
  })
  it('formata para mostrar e abre o WhatsApp direto na conversa quando há telefone', () => {
    expect(formatarTelefone('5511912345678')).toBe('(11) 91234-5678')
    expect(formatarTelefone('552123456789')).toBe('(21) 2345-6789')
    expect(linkWhatsapp('Oi', '5511912345678')).toBe('https://wa.me/5511912345678?text=Oi')
    expect(linkWhatsapp('Oi')).toBe('https://wa.me/?text=Oi')
  })
})
