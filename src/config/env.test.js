import { describe, expect, it } from 'vitest'
import { sinBarrasFinales } from './env.js'

describe('configuración de entorno', () => {
  it('elimina todas las barras finales sin expresiones regulares', () => {
    expect(sinBarrasFinales('https://api.example.com/')).toBe('https://api.example.com')
    expect(sinBarrasFinales('https://api.example.com///')).toBe('https://api.example.com')
    expect(sinBarrasFinales('/api/')).toBe('/api')
    expect(sinBarrasFinales('/api')).toBe('/api')
    expect(sinBarrasFinales('')).toBe('')
  })

  it('conserva las barras internas y los valores sin barra final', () => {
    expect(sinBarrasFinales('https://api.example.com/base')).toBe(
      'https://api.example.com/base',
    )
    expect(sinBarrasFinales('https://api.example.com/base/')).toBe(
      'https://api.example.com/base',
    )
  })

  it('procesa entradas largas y malformadas de forma determinista', () => {
    expect(sinBarrasFinales('/'.repeat(10_000))).toBe('')
    expect(sinBarrasFinales(`${'a'.repeat(10_000)}${'/'.repeat(100)}`)).toBe(
      'a'.repeat(10_000),
    )
  })
})
