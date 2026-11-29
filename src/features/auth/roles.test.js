import { describe, expect, it } from 'vitest'
import { ROLE, etiquetaRol, normalizarRol, tieneRol } from './roles'

describe('roles', () => {
  it('normaliza, compara y etiqueta roles', () => {
    expect(normalizarRol('  ADMINISTRADOR  ')).toBe('administrador')
    expect(normalizarRol(null)).toBe('')
    expect(tieneRol({ roles: ['solicitante', ' ESPECIALISTA '] }, ROLE.SOLICITANTE)).toBe(true)
    expect(tieneRol({ roles: ['Solicitante'] }, ROLE.ADMINISTRADOR)).toBe(false)
    expect(tieneRol(null, ROLE.SOLICITANTE)).toBe(false)
    expect(etiquetaRol('solicitante')).toBe('Solicitante')
    expect(etiquetaRol('ESPECIALISTA')).toBe('Especialista')
    expect(etiquetaRol('administrador')).toBe('Administrador')
    expect(etiquetaRol('Auditor')).toBe('Auditor')
  })
})
