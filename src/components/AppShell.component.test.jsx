import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppShell } from './AppShell'
import { contarNoLeidas } from '../features/notificaciones/notificaciones.api'
import { obtenerMiAcreditacion } from '../features/acreditaciones/acreditaciones.api'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../features/notificaciones/notificaciones.api', () => ({
  contarNoLeidas: vi.fn(),
}))

vi.mock('../features/acreditaciones/acreditaciones.api', () => ({
  obtenerMiAcreditacion: vi.fn(),
}))

function RutasApp() {
  return (
    <Routes>
      <Route element={<AppShell />} path="/app">
        <Route element={<div>Contenido del panel</div>} index />
      </Route>
      <Route element={<div>Pantalla de acceso</div>} path="/login" />
    </Routes>
  )
}

describe('AppShell', () => {
  beforeEach(() => {
    contarNoLeidas.mockReset().mockResolvedValue({ noLeidas: 2 })
    obtenerMiAcreditacion.mockReset().mockResolvedValue({ estadoAcreditacion: 'ACREDITADO' })
  })

  it('muestra la navegación de todos los roles y el contador de avisos', async () => {
    renderWithAuth(<RutasApp />, {
      route: '/app',
      usuario: {
        idUsuario: 1,
        nombreCompleto: 'Usuario Multirol',
        correo: 'multi@example.com',
        roles: ['Solicitante', 'Especialista', 'Administrador'],
      },
    })

    expect(await screen.findByText('Contenido del panel')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Nueva evaluación/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Mis solicitudes/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Mis certificados/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Asignaciones/ }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /Administración/ }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /Perfil/ }).length).toBeGreaterThan(0)
    expect((await screen.findAllByRole('link', { name: /Notificaciones/ })).length)
      .toBeGreaterThan(0)
    expect((await screen.findAllByText('2')).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Menú de cuenta' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Navegación principal móvil' }))
      .toBeInTheDocument()
  })
})

  it('muestra el aviso de sesión y limpia la sesión local aunque falle el servidor', async () => {
    const user = userEvent.setup()
    renderWithAuth(<RutasApp />, {
      route: '/app',
      usuario: { idUsuario: 1, nombreCompleto: 'Usuario', roles: ['Solicitante'] },
      errorSesion: 'La sesión expiró. Vuelve a iniciar sesión.',
      auth: {
        cerrarSesion: vi.fn().mockRejectedValue(new Error('servidor caído')),
      },
    })

    expect(await screen.findByText('La sesión expiró. Vuelve a iniciar sesión.'))
      .toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }))
    await user.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' }))
    expect(await screen.findByText('Pantalla de acceso')).toBeInTheDocument()
  })

  it('cierra sesión y navega al acceso cuando el servidor responde', async () => {
    const user = userEvent.setup()
    const cerrarSesion = vi.fn().mockResolvedValue()
    renderWithAuth(<RutasApp />, {
      route: '/app',
      usuario: { idUsuario: 1, nombreCompleto: 'Usuario', roles: ['Solicitante'] },
      auth: { cerrarSesion },
    })

    await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }))
    await user.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' }))

    expect(await screen.findByText('Pantalla de acceso')).toBeInTheDocument()
    expect(cerrarSesion).toHaveBeenCalledTimes(1)
  })

  it('ejecuta un único logout ante dos eventos en el mismo turno', async () => {
    contarNoLeidas.mockReset().mockResolvedValue({ noLeidas: 0 })
    const user = userEvent.setup()
    let resolver
    const pendiente = new Promise((resolve) => { resolver = resolve })
    const cerrarSesion = vi.fn().mockReturnValue(pendiente)
    renderWithAuth(<RutasApp />, {
      route: '/app',
      usuario: { idUsuario: 1, nombreCompleto: 'Usuario', roles: ['Solicitante'] },
      auth: { cerrarSesion },
    })

    await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }))
    const boton = screen.getByRole('menuitem', { name: 'Cerrar sesión' })

    await act(async () => {
      boton.click()
      boton.click()
    })

    expect(cerrarSesion).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolver()
      await Promise.resolve()
    })
    expect(await screen.findByText('Pantalla de acceso')).toBeInTheDocument()
  })
