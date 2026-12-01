import { describe, expect, it, vi } from 'vitest'
import { claveIdempotencia } from './idempotencia'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('clave de idempotencia', () => {
  it('genera un UUID criptográfico', () => {
    expect(claveIdempotencia()).toMatch(UUID_V4)
  })

  it('usa getRandomValues si randomUUID no está disponible', () => {
    const cryptoOriginal = globalThis.crypto
    const bytes = Uint8Array.from({ length: 16 }, (_, index) => index)
    const getRandomValues = vi.fn((target) => {
      target.set(bytes)
      return target
    })
    vi.stubGlobal('crypto', { getRandomValues })
    try {
      expect(claveIdempotencia()).toMatch(UUID_V4)
      expect(getRandomValues).toHaveBeenCalled()
    } finally {
      vi.stubGlobal('crypto', cryptoOriginal)
    }
  })

  it('no cae a Math.random y falla sin generador criptográfico', () => {
    const cryptoOriginal = globalThis.crypto
    const random = vi.spyOn(Math, 'random')
    vi.stubGlobal('crypto', {})
    try {
      expect(() => claveIdempotencia()).toThrow(/generador criptográfico seguro/)
      expect(random).not.toHaveBeenCalled()
    } finally {
      vi.stubGlobal('crypto', cryptoOriginal)
      random.mockRestore()
    }
  })
})
