import { describe, expect, it } from 'vitest'
import { enlacesEscritorio, enlacesMoviles } from './workspaceNavigation'

const solicitante = { roles: ['Solicitante'] }
const especialista = { roles: ['Especialista'] }
const administrador = { roles: ['Solicitante', 'Administrador'] }

describe('navegación por roles', () => {
  it('mantiene las rutas del solicitante y los certificados en escritorio', () => {
    const rutas = enlacesEscritorio(solicitante, false).map((enlace) => enlace.to)
    expect(rutas).toContain('/app/solicitudes')
    expect(rutas).toContain('/app/evaluaciones/nueva')
    expect(rutas).toContain('/app/certificados')
  })

  it('no expone evaluaciones a un especialista pendiente', () => {
    const escritorio = enlacesEscritorio(especialista, false).map((enlace) => enlace.to)
    const movil = enlacesMoviles(especialista, false).map((enlace) => enlace.to)
    expect(escritorio).toContain('/app/especialista/acreditacion')
    expect(escritorio).not.toContain('/app/especialista')
    expect(movil).toEqual([
      '/app',
      '/app/especialista/acreditacion',
      '/app/notificaciones',
      '/app/perfil',
    ])
  })

  it('incluye evaluaciones cuando el especialista está acreditado', () => {
    const movil = enlacesMoviles(especialista, true).map((enlace) => enlace.to)
    expect(movil).toContain('/app/especialista')
    expect(movil.indexOf('/app/especialista'))
      .toBeLessThan(movil.indexOf('/app/especialista/acreditacion'))
  })

  it('prioriza la navegación administrativa y no duplica rutas', () => {
    const movil = enlacesMoviles(administrador, false).map((enlace) => enlace.to)
    expect(movil).toEqual(['/app', '/app/administracion', '/app/notificaciones', '/app/perfil'])
    expect(new Set(movil).size).toBe(movil.length)
  })
})
