import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { AuthProvider } from './features/auth/AuthContext'
import { ApiError } from './lib/ApiError'
import {
  cerrarSesion,
  iniciarSesion,
  obtenerSesionActual,
  registrarCuenta,
} from './features/auth/auth.api'
import { contarNoLeidas } from './features/notificaciones/notificaciones.api'

vi.mock('./features/auth/auth.api', () => ({
  cerrarSesion: vi.fn(),
  iniciarSesion: vi.fn(),
  obtenerSesionActual: vi.fn(),
  registrarCuenta: vi.fn(),
}))
vi.mock('./features/notificaciones/notificaciones.api', () => ({
  contarNoLeidas: vi.fn(),
}))
vi.mock('./pages/WorkspaceHome', () => ({
  WorkspaceHome: () => <h1>Marcador del panel</h1>,
}))
vi.mock('./pages/NewEvaluationPage', () => ({
  NewEvaluationPage: () => <h1>Marcador de nueva evaluación</h1>,
}))
vi.mock('./pages/MyRequestsPage', () => ({
  MyRequestsPage: () => <h1>Marcador de solicitudes</h1>,
}))
vi.mock('./pages/RequestDetailPage', () => ({
  RequestDetailPage: () => <h1>Marcador de detalle</h1>,
  RequestDetailRoute: () => <h1>Marcador de detalle</h1>,
}))
vi.mock('./pages/MyCertificatesPage', () => ({
  MyCertificatesPage: () => <h1>Marcador de certificados</h1>,
}))
vi.mock('./pages/NotificationsPage', () => ({
  NotificationsPage: () => <h1>Marcador de notificaciones</h1>,
}))
vi.mock('./pages/ProfilePage', () => ({
  ProfilePage: () => <h1>Marcador de perfil</h1>,
}))
vi.mock('./pages/SpecialistAssignmentsPage', () => ({
  SpecialistAssignmentsPage: () => <h1>Marcador de especialista</h1>,
}))
vi.mock('./pages/SpecialistEvaluationPage', () => ({
  SpecialistEvaluationPage: () => <h1>Marcador de evaluación especialista</h1>,
}))
vi.mock('./pages/AdminDashboardPage', () => ({
  AdminDashboardPage: () => <h1>Marcador de administración</h1>,
}))

const usuarioSolicitante = {
  idUsuario: 1,
  nombreCompleto: 'Solicitante de prueba',
  correo: 'solicitante@example.com',
  roles: ['Solicitante'],
}

const usuarioAdministrador = {
  idUsuario: 2,
  nombreCompleto: 'Administrador de prueba',
  correo: 'admin@example.com',
  roles: ['Administrador'],
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function renderApp(ruta = '/') {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('App · rutas, sesión y navegación', () => {
  beforeEach(() => {
    obtenerSesionActual.mockReset().mockResolvedValue(usuarioSolicitante)
    iniciarSesion.mockReset()
    registrarCuenta.mockReset()
    cerrarSesion.mockReset().mockResolvedValue(null)
    contarNoLeidas.mockReset().mockResolvedValue({ noLeidas: 2 })
  })

  it('renderiza las rutas públicas y la ruta 404', async () => {
    const landing = renderApp('/')
    expect(await screen.findByRole('heading', { name: /Decide con criterio/ }))
      .toBeInTheDocument()
    landing.unmount()

    obtenerSesionActual.mockRejectedValue(new ApiError('No autenticado', { status: 401 }))
    const login = renderApp('/login')
    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
    login.unmount()

    renderApp('/ruta-inexistente')
    expect(await screen.findByRole('heading', { name: 'No encontramos esta página' }))
      .toBeInTheDocument()
  })

  it('redirige al login cuando no hay sesión y respeta la ruta protegida', async () => {
    obtenerSesionActual.mockRejectedValue(new ApiError('No autenticado', { status: 401 }))
    renderApp('/app/perfil')

    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
    expect(screen.queryByText('Marcador de perfil')).not.toBeInTheDocument()
  })

  it('muestra la sesión cargando y después la ruta protegida', async () => {
    const sesion = deferred()
    obtenerSesionActual.mockReturnValueOnce(sesion.promise)
    renderApp('/app')

    expect(screen.getByText('Comprobando tu sesión…')).toBeInTheDocument()
    await act(async () => {
      sesion.resolve(usuarioSolicitante)
    })
    expect(await screen.findByText('Marcador del panel')).toBeInTheDocument()
    expect(screen.getAllByText('Solicitante de prueba').length).toBeGreaterThan(0)
  })

  it('permite la ruta administrativa al administrador y la deniega al solicitante', async () => {
    obtenerSesionActual.mockResolvedValue(usuarioAdministrador)
    const admin = renderApp('/app/administracion')
    expect(await screen.findByText('Marcador de administración')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Administración/ })).toBeInTheDocument()
    admin.unmount()

    obtenerSesionActual.mockResolvedValue(usuarioSolicitante)
    renderApp('/app/administracion')
    expect(await screen.findByRole('heading', {
      name: 'Esta área no está disponible para tu rol',
    })).toBeInTheDocument()
  })

  it('abre y cierra el menú, y cierra la sesión desde el menú de cuenta', async () => {
    const user = userEvent.setup()
    renderApp('/app')
    expect(await screen.findByText('Marcador del panel')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Abrir menú' }))
    expect(screen.getByRole('button', { name: 'Cerrar menú' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cerrar menú' }))
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }))
    await user.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' }))
    expect(cerrarSesion).toHaveBeenCalled()
    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
  })
})

