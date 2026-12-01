import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { EvidencePreview } from './EvidencePreview'

const createObjectURL = vi.fn(() => 'blob:evidencia')
const revokeObjectURL = vi.fn()

describe('EvidencePreview', () => {
  beforeEach(() => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    })
    createObjectURL.mockClear()
    revokeObjectURL.mockClear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('muestra el spinner y no carga nada sin solicitud o evidencia', () => {
    const cargarArchivo = vi.fn()
    const { container } = render(
      <EvidencePreview cargarArchivo={cargarArchivo} evidencia={null} idSolicitud={null} />,
    )

    expect(container.querySelector('.spinner')).toBeInTheDocument()
    expect(screen.getByText('Evidencia')).toBeInTheDocument()
    expect(cargarArchivo).not.toHaveBeenCalled()
  })

  it('carga el blob, crea la URL y la revoca al desmontar', async () => {
    const cargarArchivo = vi.fn().mockResolvedValue(new Blob(['imagen'], { type: 'image/png' }))
    const { unmount } = render(
      <EvidencePreview
        cargarArchivo={cargarArchivo}
        evidencia={{ idEvidencia: 9, nombre: 'Foto frontal' }}
        idSolicitud={5}
      />,
    )

    const imagen = await screen.findByRole('img', { name: 'Evidencia Foto frontal' })
    expect(imagen).toHaveAttribute('src', 'blob:evidencia')
    expect(cargarArchivo).toHaveBeenCalledWith(5, 9, expect.any(AbortSignal))
    expect(createObjectURL).toHaveBeenCalled()

    unmount()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:evidencia')
  })

  it('muestra el error de carga y no lo muestra para AbortError', async () => {
    const error = new Error('archivo no disponible')
    const { unmount } = render(
      <EvidencePreview
        cargarArchivo={vi.fn().mockRejectedValue(error)}
        evidencia={{ idEvidencia: 1, nombre: 'Etiqueta' }}
        idSolicitud={5}
      />,
    )
    expect(await screen.findByText('No se pudo cargar')).toBeInTheDocument()
    unmount()

    const abortado = Object.assign(new Error('abortado'), { name: 'AbortError' })
    render(
      <EvidencePreview
        cargarArchivo={vi.fn().mockRejectedValue(abortado)}
        evidencia={{ idEvidencia: 1, nombre: 'Etiqueta' }}
        idSolicitud={5}
      />,
    )
    expect(screen.getByText('Etiqueta')).toBeInTheDocument()
    expect(screen.queryByText('No se pudo cargar')).not.toBeInTheDocument()
    expect(document.querySelector('.spinner')).toBeInTheDocument()
  })

  it('ignora una respuesta que llega después de desmontar', async () => {
    let resolver
    const promesa = new Promise((resolve) => {
      resolver = resolve
    })
    const { unmount } = render(
      <EvidencePreview
        cargarArchivo={vi.fn().mockReturnValue(promesa)}
        evidencia={{ idEvidencia: 2, nombre: 'Trasera' }}
        idSolicitud={8}
      />,
    )
    unmount()
    resolver(new Blob(['tarde']))

    await waitFor(() => expect(createObjectURL).not.toHaveBeenCalled())
    expect(revokeObjectURL).not.toHaveBeenCalled()
  })
})
