import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { WorkspaceHome } from './WorkspaceHome'
import { listarSolicitudes } from '../features/solicitudes/solicitudes.api'
import { renderWithAuth } from '../testing/renderWithAuth'
import userEvent from '@testing-library/user-event'

vi.mock('../features/solicitudes/solicitudes.api', () => ({
  listarSolicitudes: vi.fn(),
}))

describe('WorkspaceHome', () => {
  beforeEach(() => {
    listarSolicitudes.mockReset().mockResolvedValue({
      elementos: [],
      pagina: 1,
      tamanoPagina: 3,
      total: 0,
    })
  })

  it('muestra las acciones del solicitante y su estado vacío', async () => {
    renderWithAuth(<WorkspaceHome />, {
      usuario: { idUsuario: 1, nombreCompleto: 'Ana Pérez', roles: ['Solicitante'] },
    })

    expect(await screen.findByText('Aún no tienes solicitudes')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Nueva evaluación/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Mis solicitudes/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Mis certificados/ })).toBeInTheDocument()
  })

  it('muestra el acceso a asignaciones para especialistas', () => {
    renderWithAuth(<WorkspaceHome />, {
      usuario: { idUsuario: 2, nombreCompleto: 'Eva', roles: ['Especialista'] },
    })

    expect(screen.getByRole('link', { name: /Mis asignaciones/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Notificaciones/ })).toBeInTheDocument()
  })

  it('muestra el acceso al panel para administradores', () => {
    renderWithAuth(<WorkspaceHome />, {
      usuario: { idUsuario: 3, nombreCompleto: 'Admin', roles: ['Administrador'] },
    })

    expect(screen.getByRole('link', { name: /Panel administrativo/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Notificaciones/ })).toBeInTheDocument()
  })

  it('muestra el error, reintenta y lista las solicitudes recientes', async () => {
    const user = userEvent.setup()
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    listarSolicitudes.mockRejectedValueOnce(new Error('fallo de red'))
    renderWithAuth(<WorkspaceHome />, {
      usuario: { idUsuario: 1, nombreCompleto: 'Ana Pérez', roles: ['Solicitante'] },
    })
    expect(await screen.findByText('No pudimos cargar tus solicitudes')).toBeInTheDocument()

    listarSolicitudes.mockResolvedValueOnce({
      elementos: [{
        idSolicitud: 5,
        folio: 'SOL-5',
        nombreProducto: 'Producto',
        categoria: 'Sneakers',
        estadoCodigo: 'BORRADOR',
        estadoNombre: 'Borrador',
        fechaSolicitud: '2026-11-25T01:00:00Z',
        accionPendiente: 'Continuar borrador',
      }],
      pagina: 1,
      tamanoPagina: 3,
      total: 1,
    })
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('SOL-5')).toBeInTheDocument()
    expect(screen.getByText('Producto')).toBeInTheDocument()
    errorSpy.mockRestore()
  })

  it('muestra el estado de cuenta sin módulos para roles no reconocidos', () => {
    renderWithAuth(<WorkspaceHome />, {
      usuario: { idUsuario: 4, nombreCompleto: 'Invitado', roles: [] },
    })
    expect(screen.getByText('Tu cuenta está lista')).toBeInTheDocument()
  })
})
