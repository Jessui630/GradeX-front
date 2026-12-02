import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NotificationsPage } from './NotificationsPage'
import {
  listarNotificaciones,
  marcarLeida,
  marcarTodasLeidas,
} from '../features/notificaciones/notificaciones.api'
import { ApiError } from '../lib/ApiError'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../features/notificaciones/notificaciones.api', () => ({
  listarNotificaciones: vi.fn(),
  marcarLeida: vi.fn(),
  marcarTodasLeidas: vi.fn(),
}))

const notificacion = {
  idNotificacion: 10,
  idSolicitud: 5,
  tipoCodigo: 'CAMBIO_ESTADO',
  titulo: 'Especialista asignado',
  mensaje: 'La solicitud fue asignada.',
  leida: false,
  fechaCreacion: '2026-11-25T01:00:00Z',
  fechaLectura: null,
}

describe('NotificationsPage', () => {
  beforeEach(() => {
    listarNotificaciones.mockReset().mockResolvedValue({
      elementos: [notificacion],
      pagina: 1,
      tamanoPagina: 15,
      total: 1,
      noLeidas: 1,
    })
    marcarLeida.mockReset().mockResolvedValue(null)
    marcarTodasLeidas.mockReset().mockResolvedValue({ noLeidas: 0, actualizadas: 1 })
  })

  it('muestra avisos propios y permite marcar como leídos', async () => {
    const user = userEvent.setup()
    renderWithAuth(<NotificationsPage />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })

    expect(await screen.findByText('Especialista asignado')).toBeInTheDocument()
    expect(document.querySelector('.notification-icon-CAMBIO_ESTADO svg')).not.toBeNull()
    expect(screen.getByRole('link', { name: /Ver solicitud/ }))
      .toHaveAttribute('href', '/app/solicitudes/5')

    await user.click(screen.getByRole('button', { name: 'Marcar leída' }))
    expect(marcarLeida).toHaveBeenCalledWith(10)

    await user.click(screen.getByRole('button', { name: /Marcar todas como leídas/ }))
    expect(marcarTodasLeidas).toHaveBeenCalled()
  })

  it('muestra el estado vacío', async () => {
    listarNotificaciones.mockResolvedValue({
      elementos: [],
      pagina: 1,
      tamanoPagina: 15,
      total: 0,
      noLeidas: 0,
    })
    renderWithAuth(<NotificationsPage />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })
    expect(await screen.findByText('Sin notificaciones')).toBeInTheDocument()
  })

  it('filtra, pagina, marca todas y muestra errores de acciones', async () => {
    const user = userEvent.setup()
    listarNotificaciones.mockImplementation(async ({ pagina, soloNoLeidas }) => ({
      elementos: [notificacion],
      pagina,
      tamanoPagina: 15,
      total: 40,
      noLeidas: soloNoLeidas ? 1 : 2,
    }))
    renderWithAuth(<NotificationsPage />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })

    expect(await screen.findByText('Especialista asignado')).toBeInTheDocument()
    expect(screen.getByText(/Página 1 de 3/)).toBeInTheDocument()
    expect(listarNotificaciones).toHaveBeenLastCalledWith({
      pagina: 1,
      tamanoPagina: 15,
      soloNoLeidas: false,
    })

    await user.click(screen.getByRole('button', { name: /No leídas/ }))
    expect(listarNotificaciones).toHaveBeenLastCalledWith({
      pagina: 1,
      tamanoPagina: 15,
      soloNoLeidas: true,
    })
    await screen.findByText('Especialista asignado')

    await user.click(screen.getByRole('button', { name: /Siguiente/ }))
    expect(listarNotificaciones).toHaveBeenLastCalledWith({
      pagina: 2,
      tamanoPagina: 15,
      soloNoLeidas: true,
    })
    expect(await screen.findByText(/Página 2 de 3/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Anterior/ }))
    expect(listarNotificaciones).toHaveBeenLastCalledWith({
      pagina: 1,
      tamanoPagina: 15,
      soloNoLeidas: true,
    })

    marcarTodasLeidas.mockRejectedValueOnce(new ApiError('No se pudo marcar', { status: 409 }))
    await user.click(screen.getByRole('button', { name: /Marcar todas como leídas/ }))
    expect(await screen.findByText('No se pudo marcar')).toBeInTheDocument()
  })

  it('muestra error inicial y permite marcar una notificación con error', async () => {
    listarNotificaciones.mockRejectedValueOnce(new ApiError('Avisos no disponibles', { status: 503 }))
    const { unmount } = renderWithAuth(<NotificationsPage />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })
    expect(await screen.findByText('Avisos no disponibles')).toBeInTheDocument()
    unmount()

    listarNotificaciones.mockResolvedValue({
      elementos: [notificacion],
      pagina: 1,
      tamanoPagina: 15,
      total: 1,
      noLeidas: 1,
    })
    marcarLeida.mockRejectedValueOnce(new ApiError('No se pudo marcar una', { status: 409 }))
    renderWithAuth(<NotificationsPage />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })
    await screen.findByText('Especialista asignado')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Marcar leída' }))
    expect(await screen.findByText('No se pudo marcar una')).toBeInTheDocument()
  })

  it('construye enlaces según rol y tipo de aviso', async () => {
    const asignacion = {
      ...notificacion,
      idNotificacion: 11,
      titulo: 'Nueva solicitud asignada',
      tipoCodigo: 'ASIGNACION',
    }
    listarNotificaciones.mockResolvedValue({
      elementos: [asignacion],
      pagina: 1,
      tamanoPagina: 15,
      total: 1,
      noLeidas: 0,
    })
    const especialista = renderWithAuth(<NotificationsPage />, {
      usuario: { idUsuario: 2, roles: ['Especialista'] },
    })
    expect(await screen.findByRole('link', { name: /Ver solicitud/ }))
      .toHaveAttribute('href', '/app/especialista/asignaciones/5')
    expect(screen.getByRole('button', { name: /Marcar todas como leídas/ })).toBeDisabled()
    especialista.unmount()

    renderWithAuth(<NotificationsPage />, {
      usuario: { idUsuario: 3, roles: ['Administrador'] },
    })
    expect(await screen.findByText('Nueva solicitud asignada')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Ver solicitud/ })).not.toBeInTheDocument()
  })
})

