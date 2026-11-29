import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SpecialistAssignmentsPage } from './SpecialistAssignmentsPage'
import { listarAsignaciones } from '../features/especialista/especialista.api'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../features/especialista/especialista.api', () => ({
  listarAsignaciones: vi.fn(),
}))

const asignacion = {
  idSolicitud: 5,
  folio: 'SOL-5',
  nombreProducto: 'Producto de prueba',
  categoria: 'Sneakers',
  marca: 'Marca',
  estadoCodigo: 'ASIGNADA',
  estadoNombre: 'Asignada',
  fechaSolicitud: '2026-11-25T01:00:00Z',
  fechaAsignacion: '2026-11-25T02:00:00Z',
  evidenciasActivas: 2,
  evaluacionIniciada: false,
  fechaFinalizacion: null,
}

describe('SpecialistAssignmentsPage', () => {
  beforeEach(() => {
    listarAsignaciones.mockReset().mockResolvedValue({
      elementos: [asignacion],
      pagina: 1,
      tamanoPagina: 10,
      total: 1,
    })
  })

  it('muestra las asignaciones propias y filtra por estado', async () => {
    const user = userEvent.setup()
    renderWithAuth(<SpecialistAssignmentsPage />, {
      usuario: { idUsuario: 2, roles: ['Especialista'] },
    })

    expect(await screen.findByText('SOL-5')).toBeInTheDocument()
    expect(screen.getByText('Producto de prueba')).toBeInTheDocument()
    expect(screen.getByText('Asignada')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /SOL-5/ }))
      .toHaveAttribute('href', '/app/especialista/asignaciones/5')

    await user.click(screen.getByRole('button', { name: 'Finalizadas' }))
    expect(listarAsignaciones).toHaveBeenLastCalledWith({
      pagina: 1,
      tamanoPagina: 10,
      estado: 'FINALIZADA',
    })
  })

  it('muestra vacío, error y paginación', async () => {
    const user = userEvent.setup()
    listarAsignaciones.mockResolvedValueOnce({
      elementos: [],
      pagina: 1,
      tamanoPagina: 10,
      total: 0,
    })
    const vacio = renderWithAuth(<SpecialistAssignmentsPage />, {
      usuario: { idUsuario: 2, roles: ['Especialista'] },
    })
    expect(await screen.findByText('No tienes asignaciones con este filtro')).toBeInTheDocument()
    vacio.unmount()
    listarAsignaciones.mockClear()

    listarAsignaciones.mockRejectedValueOnce(new Error('fallo'))
    renderWithAuth(<SpecialistAssignmentsPage />, {
      usuario: { idUsuario: 2, roles: ['Especialista'] },
    })
    expect(await screen.findByText('Error al cargar asignaciones')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(listarAsignaciones).toHaveBeenCalledTimes(2)
  })

  it('pagina y muestra asignaciones con y sin evaluación iniciada', async () => {
    const user = userEvent.setup()
    listarAsignaciones.mockImplementation(async ({ pagina }) => ({
      elementos: [{
        ...asignacion,
        idSolicitud: pagina === 1 ? 5 : 6,
        folio: pagina === 1 ? 'SOL-5' : 'SOL-6',
        evidenciasActivas: pagina === 1 ? 1 : 3,
        evaluacionIniciada: pagina === 2,
      }],
      pagina,
      tamanoPagina: 10,
      total: 20,
    }))
    renderWithAuth(<SpecialistAssignmentsPage />, {
      usuario: { idUsuario: 2, roles: ['Especialista'] },
    })
    expect(await screen.findByText('1 evidencia')).toBeInTheDocument()
    expect(screen.getByText('Sin evaluación')).toBeInTheDocument()
    expect(screen.getByText(/Página 1 de 2/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Siguiente/ }))
    expect(await screen.findByText('SOL-6')).toBeInTheDocument()
    expect(screen.getByText('3 evidencias')).toBeInTheDocument()
    expect(screen.getByText('Evaluación iniciada')).toBeInTheDocument()
    expect(screen.getByText(/Página 2 de 2/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Anterior/ }))
    expect(await screen.findByText('SOL-5')).toBeInTheDocument()
  })
})
