import { describe, it, expect, afterEach } from 'vitest'
import { fmt, fmtK, definirValoresOcultos, MASCARA_VALOR } from '../utils.js'

describe('ocultar valores (olhinho)', () => {
  afterEach(() => definirValoresOcultos(false))
  it('mostra normalmente por padrão', () => {
    expect(fmt(1234.5)).toBe('R$ 1.234,50')
    expect(fmtK(1500)).toBe('R$ 1.500')
  })
  it('mascara fmt e fmtK quando oculto e volta ao normal depois', () => {
    definirValoresOcultos(true)
    expect(fmt(1234.5)).toBe(MASCARA_VALOR)
    expect(fmtK(-1500)).toBe(MASCARA_VALOR)
    definirValoresOcultos(false)
    expect(fmt(10)).toBe('R$ 10,00')
  })
})
