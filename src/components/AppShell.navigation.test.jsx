import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppShell } from './AppShell'
import { renderWithAuth } from '../testing/renderWithAuth'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  contarNoLeidas: vi.fn(),
}))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => mocks.navigate }
})

vi.mock('../features/notificaciones/notificaciones.api', () => ({
  contarNoLeidas: mocks.contarNoLeidas,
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

describe('AppShell · navegación de cierre de sesión', () => {
  beforeEach(() => {
    mocks.navigate.mockReset()
    mocks.contarNoLeidas.mockReset().mockResolvedValue({ noLeidas: 0 })
  })

  it('muestra un error específico y conserva la sesión local cerrada si falla la navegación', async () => {
    const user = userEvent.setup()
    const cerrarSesion = vi.fn().mockResolvedValue()
    mocks.navigate.mockRejectedValue(new Error('navegación no disponible'))

    renderWithAuth(<RutasApp />, {
      route: '/app',
      usuario: { idUsuario: 1, nombreCompleto: 'Usuario', roles: ['Solicitante'] },
      auth: { cerrarSesion },
    })

    await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }))
    await user.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La sesión se cerró, pero no pudimos completar la navegación.',
    )
    expect(cerrarSesion).toHaveBeenCalledTimes(1)
    expect(mocks.navigate).toHaveBeenCalledWith('/login', { replace: true })

    await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }))
    await user.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' }))
    expect(cerrarSesion).toHaveBeenCalledTimes(1)
  })
})
