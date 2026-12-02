import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({
  apiFetch: vi.fn().mockResolvedValue({ ok: true }),
  apiUpload: vi.fn().mockResolvedValue({ ok: true }),
  apiBlob: vi.fn().mockResolvedValue(new Blob()),
}))

import { apiBlob, apiFetch, apiUpload } from '../../lib/api'
import {
  descargarDocumentoAcreditacion,
  eliminarDocumentoAcreditacion,
  enviarAcreditacion,
  guardarPerfilEspecialista,
  listarAcreditacionesAdmin,
  obtenerAcreditacionAdmin,
  obtenerMiAcreditacion,
  resolverAcreditacionAdmin,
  subirDocumentoAcreditacion,
} from './acreditaciones.api'

describe('acreditaciones.api', () => {
  beforeEach(() => {
    apiFetch.mockClear()
    apiUpload.mockClear()
    apiBlob.mockClear()
  })

  it('consulta y guarda el perfil del especialista', async () => {
    await obtenerMiAcreditacion()
    expect(apiFetch).toHaveBeenCalledWith('/especialista/acreditacion')

    await guardarPerfilEspecialista({ profesion: 'Test' })
    expect(apiFetch).toHaveBeenCalledWith('/especialista/acreditacion/perfil', {
      method: 'PUT',
      body: { profesion: 'Test' },
      csrf: true,
    })
  })

  it('gestiona documentos y envio', async () => {
    const formData = new FormData()
    await subirDocumentoAcreditacion(formData)
    expect(apiUpload).toHaveBeenCalledWith('/especialista/acreditacion/documentos', formData)

    await eliminarDocumentoAcreditacion(7)
    expect(apiFetch).toHaveBeenCalledWith('/especialista/acreditacion/documentos/7', {
      method: 'DELETE',
      csrf: true,
    })

    await enviarAcreditacion()
    expect(apiFetch).toHaveBeenCalledWith('/especialista/acreditacion/enviar', {
      method: 'POST',
      csrf: true,
    })
  })

  it('lista y resuelve acreditaciones administrativas', async () => {
    await listarAcreditacionesAdmin({ estado: 'PENDIENTE_REVISION', idCategoria: 7, buscar: 'ana' })
    expect(apiFetch).toHaveBeenCalledWith(
      '/administracion/acreditaciones?pagina=1&tamanoPagina=15&estado=PENDIENTE_REVISION&idCategoria=7&buscar=ana',
    )

    await obtenerAcreditacionAdmin(4)
    expect(apiFetch).toHaveBeenCalledWith('/administracion/acreditaciones/4')

    await resolverAcreditacionAdmin(4, 'aprobar', { categorias: [1] })
    expect(apiFetch).toHaveBeenCalledWith('/administracion/acreditaciones/4/aprobar', {
      method: 'POST',
      body: { categorias: [1] },
      csrf: true,
    })
  })

  it('descarga documentos con el accept correcto', async () => {
    await descargarDocumentoAcreditacion(3, 9, false)
    expect(apiBlob).toHaveBeenCalledWith(
      '/especialista/acreditacion/documentos/9/archivo',
      { accept: 'application/pdf,image/*' },
    )
    await descargarDocumentoAcreditacion(3, 9, true)
    expect(apiBlob).toHaveBeenCalledWith(
      '/administracion/acreditaciones/3/documentos/9/archivo',
      { accept: 'application/pdf,image/*' },
    )
  })
})
