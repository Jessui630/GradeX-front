import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AdminAssignmentsPage } from './AdminAssignmentsPage'
import {
  asignarEspecialista,
  listarSolicitudesAsignacion,
  obtenerSolicitudAsignacion,
} from '../features/administracion/administracion.api'
import { ApiError } from '../lib/ApiError'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../features/administracion/administracion.api', () => ({
  asignarEspecialista: vi.fn(),
  listarSolicitudesAsignacion: vi.fn(),
  obtenerSolicitudAsignacion: vi.fn(),
}))

const resumen = {
  idSolicitud: 5,
  folio: 'SOL-5',
  nombreProducto: 'Producto de prueba',
  categoria: 'Sneakers',
  marca: 'Marca',
  estadoCodigo: 'PENDIENTE_ASIGNACION',
  estadoNombre: 'Pendiente de asignación',
  fechaSolicitud: '2026-11-25T01:00:00Z',
  especialistasCompatibles: 1,
  asignacion: null,
}

const detalle = {
  idSolicitud: 5,
  folio: 'SOL-5',
  nombreProducto: 'Producto de prueba',
  modelo: 'Modelo M',
  idCategoria: 1,
  categoria: 'Sneakers',
  idMarca: 1,
  marca: 'Marca',
  estadoCodigo: 'PENDIENTE_ASIGNACION',
  estadoNombre: 'Pendiente de asignación',
  fechaSolicitud: '2026-11-25T01:00:00Z',
  fechaUltimoCambio: '2026-11-25T01:00:00Z',
  puedeAsignarse: true,
  asignacion: null,
  especialistasCompatibles: [{
    idEspecialista: 7,
    nombre: 'Especialista compatible',
    aniosExperiencia: 5,
    nivel: 'EXPERTO',
    idCategoria: 1,
    categoria: 'Sneakers',
    idMarca: null,
    marca: null,
    cargaActiva: 2,
    coincideMarca: false,
  }],
}

describe('AdminAssignmentsPage', () => {
  beforeEach(() => {
    listarSolicitudesAsignacion.mockReset().mockResolvedValue({
      elementos: [resumen],
      pagina: 1,
      tamanoPagina: 10,
      total: 1,
    })
    obtenerSolicitudAsignacion.mockReset().mockResolvedValue(detalle)
    asignarEspecialista.mockReset().mockResolvedValue({
      idAsignacion: 1,
      idSolicitud: 5,
      folio: 'SOL-5',
      idEspecialista: 7,
      especialista: 'Especialista compatible',
      fechaAsignacion: '2026-11-25T02:00:00Z',
      estadoCodigo: 'ASIGNADA',
      estadoNombre: 'Asignada',
    })
  })

  it('consulta la solicitud y asigna el especialista compatible', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminAssignmentsPage />, {
      usuario: { idUsuario: 1, roles: ['Administrador'] },
    })

    expect(await screen.findAllByText('SOL-5')).not.toHaveLength(0)
    expect(await screen.findByText('Especialista compatible')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Asignar/ }))

    expect(asignarEspecialista).toHaveBeenCalledWith(5, 7)
    expect(await screen.findByText('Solicitud asignada a Especialista compatible.'))
      .toBeInTheDocument()
  })

  it('filtra, muestra vacío, error y pagina solicitudes', async () => {
    const user = userEvent.setup()
    listarSolicitudesAsignacion.mockResolvedValueOnce({
      elementos: [],
      pagina: 1,
      tamanoPagina: 10,
      total: 0,
    })
    renderWithAuth(<AdminAssignmentsPage />)
    expect(await screen.findByText('Sin solicitudes')).toBeInTheDocument()
    expect(listarSolicitudesAsignacion).toHaveBeenCalledWith({
      pagina: 1,
      tamanoPagina: 10,
      estado: 'PENDIENTE_ASIGNACION',
    })

    await user.click(screen.getByRole('button', { name: 'Asignadas' }))
    expect(await screen.findAllByText('SOL-5')).not.toHaveLength(0)
    expect(listarSolicitudesAsignacion).toHaveBeenLastCalledWith({
      pagina: 1,
      tamanoPagina: 10,
      estado: 'ASIGNADA',
    })

    listarSolicitudesAsignacion.mockImplementation(async ({ pagina: paginaActual }) => ({
      elementos: [resumen],
      pagina: paginaActual,
      tamanoPagina: 10,
      total: 16,
    }))
    await user.click(screen.getByRole('button', { name: /Todas/ }))
    await screen.findAllByText('SOL-5')
    await user.click(screen.getByRole('button', { name: /Siguiente/ }))
    expect(listarSolicitudesAsignacion).toHaveBeenLastCalledWith({
      pagina: 2,
      tamanoPagina: 10,
      estado: undefined,
    })
    expect(screen.getByText(/Página 2 de 2/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Anterior/ }))
    expect(listarSolicitudesAsignacion).toHaveBeenLastCalledWith({
      pagina: 1,
      tamanoPagina: 10,
      estado: undefined,
    })
  })

  it('muestra errores de listado, detalle y asignación', async () => {
    listarSolicitudesAsignacion.mockRejectedValueOnce(
      new ApiError('Listado no disponible', { status: 503 }),
    )
    const { unmount } = renderWithAuth(<AdminAssignmentsPage />)
    expect(await screen.findByText('Listado no disponible')).toBeInTheDocument()
    unmount()

    listarSolicitudesAsignacion.mockResolvedValue({
      elementos: [resumen],
      pagina: 1,
      tamanoPagina: 10,
      total: 1,
    })
    obtenerSolicitudAsignacion.mockRejectedValueOnce(
      new ApiError('Detalle no disponible', { status: 503 }),
    )
    const segundo = renderWithAuth(<AdminAssignmentsPage />)
    expect(await screen.findByText('Detalle no disponible')).toBeInTheDocument()
    segundo.unmount()

    obtenerSolicitudAsignacion.mockResolvedValue(detalle)
    asignarEspecialista.mockRejectedValueOnce(
      new ApiError('La solicitud cambió de estado.', { status: 409 }),
    )
    renderWithAuth(<AdminAssignmentsPage />)
    await screen.findByText('Especialista compatible')
    await userEvent.setup().click(screen.getByRole('button', { name: /Asignar/ }))
    expect(await screen.findByText('La solicitud cambió de estado.')).toBeInTheDocument()
  })

  it('muestra una asignación existente y el caso sin especialistas compatibles', async () => {
    obtenerSolicitudAsignacion.mockResolvedValueOnce({
      ...detalle,
      puedeAsignarse: false,
      asignacion: {
        idAsignacion: 3,
        especialista: 'Especialista previo',
        fechaAsignacion: '2026-11-25T02:00:00Z',
      },
      especialistasCompatibles: [],
    })
    const { unmount } = renderWithAuth(<AdminAssignmentsPage />)
    expect(await screen.findByText(/Asignada a Especialista previo/)).toBeInTheDocument()
    expect(screen.queryByText('Especialistas compatibles')).not.toBeInTheDocument()
    unmount()

    obtenerSolicitudAsignacion.mockResolvedValue({
      ...detalle,
      especialistasCompatibles: [],
    })
    renderWithAuth(<AdminAssignmentsPage />)
    expect(await screen.findByText(/No hay especialistas activos compatibles/)).toBeInTheDocument()
  })

  it('selecciona otra solicitud y muestra el estado de asignación en curso', async () => {
    const segunda = {
      ...resumen,
      idSolicitud: 6,
      folio: 'SOL-6',
      nombreProducto: 'Producto seis',
    }
    listarSolicitudesAsignacion.mockResolvedValue({
      elementos: [resumen, segunda],
      pagina: 1,
      tamanoPagina: 10,
      total: 2,
    })
    const pendiente = {
      promise: null,
      resolve: null,
    }
    pendiente.promise = new Promise((resolve) => {
      pendiente.resolve = resolve
    })
    obtenerSolicitudAsignacion.mockImplementation(async (id) => {
      if (id === 6) return { ...detalle, idSolicitud: 6, folio: 'SOL-6', nombreProducto: 'Producto seis' }
      return detalle
    })
    asignarEspecialista.mockReturnValueOnce(pendiente.promise)
    renderWithAuth(<AdminAssignmentsPage />)
    await screen.findByText('SOL-6')
    await userEvent.setup().click(screen.getByText('SOL-6').closest('button'))
    expect(await screen.findByRole('heading', { name: 'Producto seis', level: 2 })).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: /Asignar/ }))
    expect(screen.getByRole('button', { name: /Asignando/ })).toBeDisabled()
    pendiente.resolve({
      especialista: 'Especialista compatible',
    })
    expect(await screen.findByText(/Solicitud asignada a Especialista compatible/)).toBeInTheDocument()
  })

  it('ignora el detalle que resuelve después del desmontaje', async () => {
    let resolverDetalle
    obtenerSolicitudAsignacion.mockReturnValueOnce(new Promise((resolve) => {
      resolverDetalle = resolve
    }))

    const { unmount } = renderWithAuth(<AdminAssignmentsPage />)
    await screen.findByText('SOL-5')
    await waitFor(() => expect(obtenerSolicitudAsignacion).toHaveBeenCalled())
    unmount()

    resolverDetalle(detalle)
    await Promise.resolve()
    await Promise.resolve()
  })
})




  it('presenta detalles sin marca o modelo y especialistas sin años', async () => {
    listarSolicitudesAsignacion.mockResolvedValue({
      elementos: [{ ...resumen, marca: null }],
      pagina: 1,
      tamanoPagina: 10,
      total: 1,
    })
    obtenerSolicitudAsignacion.mockResolvedValue({
      ...detalle,
      marca: null,
      modelo: null,
      especialistasCompatibles: [{
        idEspecialista: 8,
        nombre: 'Especialista sin años',
        aniosExperiencia: null,
        nivel: 'GENERAL',
        cargaActiva: 0,
        coincideMarca: true,
      }],
    })
    renderWithAuth(<AdminAssignmentsPage />)
    expect(await screen.findByText('Especialista sin años')).toBeInTheDocument()
    expect(screen.getByText('Sin marca')).toBeInTheDocument()
    expect(screen.getByText('No indicado')).toBeInTheDocument()
    expect(screen.getByText(/0 asignaciones activas/)).toBeInTheDocument()
    expect(screen.getByText(/coincide marca/)).toBeInTheDocument()
  })

