import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ProfilePage } from './ProfilePage'
import {
  cambiarContrasena,
  obtenerPerfil,
} from '../features/perfil/perfil.api'
import { renderWithAuth } from '../testing/renderWithAuth'

const { navigateMock } = vi.hoisted(() => ({ navigateMock: vi.fn() }))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => navigateMock }
})

vi.mock('../features/perfil/perfil.api', () => ({
  obtenerPerfil: vi.fn(),
  actualizarPerfil: vi.fn(),
  cambiarContrasena: vi.fn(),
}))

const perfil = {
  idUsuario: 1,
  nombreCompleto: 'Usuario de prueba',
  correo: 'usuario@example.com',
  recibirNotificaciones: true,
  roles: ['Solicitante'],
  fechaCreacion: '2026-11-01T00:00:00Z',
}

function RutasPerfil() {
  return (
    <Routes>
      <Route element={<ProfilePage />} path="/app/perfil" />
      <Route element={<div>Pantalla de acceso</div>} path="/login" />
    </Routes>
  )
}

describe('ProfilePage · navegación', () => {
  beforeEach(() => {
    navigateMock.mockReset().mockResolvedValue(undefined)
    obtenerPerfil.mockReset().mockResolvedValue(perfil)
    cambiarContrasena.mockReset().mockResolvedValue(null)
  })

  it('maneja el rechazo de navigate sin dejar una promesa sin controlar', async () => {
    const user = userEvent.setup()
    const cerrarSesion = vi.fn().mockResolvedValue(undefined)
    navigateMock.mockRejectedValueOnce(new Error('fallo de navegación'))

    renderWithAuth(<RutasPerfil />, {
      route: '/app/perfil',
      usuario: perfil,
      auth: { cerrarSesion },
    })

    await screen.findByRole('heading', { name: 'Perfil' })
    await user.type(screen.getByLabelText('Contraseña actual'), 'Actual segura 2026!')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'Nueva segura 2026!')
    await user.type(
      screen.getByLabelText('Confirmar nueva contraseña'),
      'Nueva segura 2026!',
    )
    await user.click(screen.getByRole('button', { name: /Actualizar contraseña/ }))

    expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true })
    expect(cerrarSesion).toHaveBeenCalled()
    expect(
      await screen.findByText('Ocurrió un error inesperado. Intenta nuevamente.'),
    ).toBeInTheDocument()
  })
})
