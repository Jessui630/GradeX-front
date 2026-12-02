import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RequestDetailPage } from './RequestDetailPage'
import { obtenerRequisitos } from '../features/catalog/catalog.api'
import { obtenerCertificadoSolicitud } from '../features/certificados/certificados.api'
import { obtenerSolicitud, subirEvidencia } from '../features/solicitudes/solicitudes.api'
import { ApiError } from '../lib/ApiError'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../features/catalog/catalog.api', () => ({
  obtenerRequisitos: vi.fn(),
}))
vi.mock('../features/certificados/certificados.api', () => ({
  obtenerCertificadoSolicitud: vi.fn(),
}))
vi.mock('../features/solicitudes/solicitudes.api', () => ({
  obtenerSolicitud: vi.fn(),
  subirEvidencia: vi.fn(),
}))
vi.mock('../components/EvidencePreview', () => ({
  EvidencePreview: ({ evidencia }) => <span>Evidencia {evidencia.nombre}</span>,
}))

const detalleBase = {
  idSolicitud: 5,
  folio: 'SOL-5',
  nombreProducto: 'Producto de prueba',
  modelo: 'Modelo M',
  sku: 'SKU-1',
  numeroSerie: 'SERIE-1',
  imei: null,
  accesorios: null,
  descripcion: 'Descripción del producto',
  observaciones: null,
  idCategoria: 1,
  categoria: 'Sneakers',
  marca: 'Marca de prueba',
  estadoCodigo: 'FINALIZADA',
  estadoNombre: 'Finalizada',
  esBorrador: false,
  fechaSolicitud: '2026-11-25T01:00:00Z',
  fechaUltimoCambio: '2026-11-25T02:00:00Z',
  accionPendiente: null,
  evidencias: [],
  seguimiento: [],
  especialista: { idEspecialista: 1, nombre: 'Especialista de prueba' },
  evaluacion: { dictamen: 'AUTENTICO', fechaFin: '2026-11-25T02:00:00Z' },
  certificadoDisponible: true,
  evidenciaAdicionalSolicitada: null,
  resultadosEvaluacion: [],
}

const certificado = {
  idCertificado: 2,
  idSolicitud: 5,
  folio: 'SOL-5',
  numeroCertificado: 'GX-20261125-ABCD1234',
  qrToken: '7a8ea714-73cc-435a-9ea8-6bb99e66dc18',
  fechaEmision: '2026-11-25T02:00:00Z',
  fechaVencimiento: null,
  estadoCodigo: 'EMITIDO',
  estadoNombre: 'Emitido',
  nombreProducto: 'Producto de prueba',
  modelo: 'Modelo M',
  categoria: 'Sneakers',
  marca: 'Marca de prueba',
  dictamen: 'NO_AUTENTICO',
  conditionGrade: 5.5,
  especialista: 'Especialista de prueba',
  especialidad: 'Sneakers',
}

describe('RequestDetailPage', () => {
  beforeEach(() => {
    obtenerSolicitud.mockReset()
    obtenerCertificadoSolicitud.mockReset()
    obtenerRequisitos.mockReset()
    subirEvidencia.mockReset()
  })

  it('muestra el certificado real, su dictamen y el QR', async () => {
    obtenerSolicitud.mockResolvedValue(detalleBase)
    obtenerCertificadoSolicitud.mockResolvedValue(certificado)
    renderWithAuth(<RequestDetailPage id="5" />, {
      route: '/app/solicitudes/5',
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })

    expect(await screen.findByRole('heading', { name: 'Producto de prueba' }))
      .toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: certificado.numeroCertificado }))
      .toBeInTheDocument()
    expect(screen.getByText('No auténtico')).toBeInTheDocument()
    expect(screen.getByText('5.50 / 10')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Verificar certificado/ })).toHaveAttribute(
      'href',
      '/verificar/7a8ea714-73cc-435a-9ea8-6bb99e66dc18',
    )
    expect(screen.getByRole('img', {
      name: 'Código QR de verificación pública del certificado',
    })).toBeInTheDocument()
  })

  it('permite adjuntar evidencia adicional cuando falta evidencia', async () => {
    obtenerSolicitud.mockResolvedValue({
      ...detalleBase,
      estadoCodigo: 'FALTA_EVIDENCIA',
      estadoNombre: 'Falta evidencia',
      certificadoDisponible: false,
      evidenciaAdicionalSolicitada: 'Adjunta una etiqueta adicional.',
      evaluacion: null,
    })
    obtenerRequisitos.mockResolvedValue({
      evidencias: [
        { idTipoEvidencia: 2, nombre: 'Etiqueta', cantidadMaxima: 3 },
      ],
    })
    subirEvidencia.mockResolvedValue({ idEvidencia: 8 })
    const user = userEvent.setup()
    renderWithAuth(<RequestDetailPage id="5" />, {
      route: '/app/solicitudes/5',
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })

    expect(await screen.findByText('El especialista solicitó más información'))
      .toBeInTheDocument()
    expect(screen.getByText('Adjunta una etiqueta adicional.')).toBeInTheDocument()
    expect(await screen.findByRole('option', { name: 'Etiqueta' })).toBeInTheDocument()
    expect(screen.getByLabelText('Tipo de evidencia')).toHaveValue('2')
    const archivoInput = screen.getByLabelText(/Imagen \(JPG, PNG o WEBP/)
    await user.upload(
      archivoInput,
      new File(['imagen'], 'etiqueta.png', { type: 'image/png' }),
    )
    expect(archivoInput.files).toHaveLength(1)
    fireEvent.submit(archivoInput.closest('form'))
    expect(screen.queryByText('Selecciona una imagen.')).not.toBeInTheDocument()
    expect(screen.queryByText(
      'Selecciona un tipo de evidencia con capacidad disponible.',
    )).not.toBeInTheDocument()

    expect(subirEvidencia).toHaveBeenCalled()
    expect(await screen.findByText(
      'Evidencia adicional enviada. La evaluación continuará.',
    )).toBeInTheDocument()
  })

  it('maneja un id inválido y el error de carga', async () => {
    const invalido = renderWithAuth(<RequestDetailPage id="0" />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })
    expect(await screen.findByText('La solicitud indicada no es válida.')).toBeInTheDocument()
    invalido.unmount()

    obtenerSolicitud.mockRejectedValueOnce(new ApiError('Solicitud no encontrada', { status: 404 }))
    renderWithAuth(<RequestDetailPage id="5" />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })
    expect(await screen.findByText('Solicitud no encontrada')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Volver a Mis solicitudes/ })).toBeInTheDocument()
  })

  it('muestra acción pendiente, seguimiento, resultados y evidencia', async () => {
    obtenerSolicitud.mockResolvedValue({
      ...detalleBase,
      estadoCodigo: 'EN_EVALUACION',
      estadoNombre: 'En evaluación',
      certificadoDisponible: false,
      accionPendiente: 'El especialista está revisando el producto.',
      especialista: null,
      evaluacion: { dictamen: null },
      evidencias: [
        { idEvidencia: 1, nombre: 'Frente', nombreOriginal: 'frente.png', tamanoBytes: 1024, descripcion: 'Vista frontal' },
        { idEvidencia: 2, nombre: 'Etiqueta', nombreOriginal: 'etiqueta.png', tamanoBytes: 2048 },
      ],
      seguimiento: [
        { titulo: 'Estado actual', fecha: '2026-11-25T02:00:00Z' },
        { titulo: 'Solicitud enviada', fecha: '2026-11-25T01:30:00Z', detalle: 'Recibida por GradeX' },
      ],
      resultadosEvaluacion: [
        { idCriterio: 1, nombre: 'Condición', valorNumerico: 0, valorTexto: null, valorBooleano: null },
        { idCriterio: 2, nombre: 'Comentario', valorNumerico: null, valorTexto: 'Texto', valorBooleano: null },
        { idCriterio: 3, nombre: 'Caja', valorNumerico: null, valorTexto: null, valorBooleano: false },
        { idCriterio: 4, nombre: 'Vacío', valorNumerico: null, valorTexto: null, valorBooleano: null },
      ],
    })
    renderWithAuth(<RequestDetailPage id="5" />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })

    expect(await screen.findByText('El especialista está revisando el producto.'))
      .toBeInTheDocument()
    expect(screen.getByText('Solicitud enviada')).toBeInTheDocument()
    expect(screen.getByText('Recibida por GradeX')).toBeInTheDocument()
    expect(screen.queryByText('Estado actual')).not.toBeInTheDocument()
    expect(screen.getByText('Aún no hay especialista asignado.')).toBeInTheDocument()
    expect(screen.getByText('Dictamen: En proceso')).toBeInTheDocument()
    expect(screen.getByText('2 archivos')).toBeInTheDocument()
    expect(screen.getByText('Evidencia Frente')).toBeInTheDocument()
    expect(screen.getByText('Vista frontal')).toBeInTheDocument()
    expect(screen.getByText('Frente')).toBeInTheDocument()
    expect(screen.getByText(/1.0 KB/)).toBeInTheDocument()
    expect(screen.getByText('0')).toBeInTheDocument()
    expect(screen.getByText('Texto')).toBeInTheDocument()
    expect(screen.getByText('No')).toBeInTheDocument()
    expect(screen.getByText('Sin valor')).toBeInTheDocument()
  })

  it('trunca visualmente nombres de archivo largos y conserva el nombre completo en title', async () => {
    const nombreLargo = `UHZC-${'9SQ9tnGZ7I'.repeat(24)}.png`
    obtenerCertificadoSolicitud.mockResolvedValue(null)
    obtenerSolicitud.mockResolvedValue({
      ...detalleBase,
      evidencias: [{
        idEvidencia: 1,
        nombre: 'Vista general',
        nombreOriginal: nombreLargo,
        tamanoBytes: 2048,
      }],
    })
    renderWithAuth(<RequestDetailPage id="5" />, {
      route: '/app/solicitudes/5',
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })

    const nombre = await screen.findByTitle(nombreLargo)
    expect(nombre).toHaveClass('file-name')
    expect(nombre).toHaveTextContent(nombreLargo)
  })

  it('copia el enlace de verificación, gestiona su error e imprime', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const print = vi.fn()
    Object.defineProperty(window, 'print', { configurable: true, value: print })
    obtenerSolicitud.mockResolvedValue({
      ...detalleBase,
      estadoCodigo: 'FINALIZADA',
      certificadoDisponible: true,
    })
    obtenerCertificadoSolicitud.mockResolvedValue(certificado)
    renderWithAuth(<RequestDetailPage id="5" />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })

    await screen.findByRole('heading', { name: certificado.numeroCertificado })
    await user.click(screen.getByRole('button', { name: /Copiar enlace/ }))
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(
      `/verificar/${certificado.qrToken}`,
    ))
    expect(await screen.findByText('Enlace de verificación copiado.')).toBeInTheDocument()

    writeText.mockRejectedValueOnce(new Error('sin permiso'))
    await user.click(screen.getByRole('button', { name: /Copiar enlace/ }))
    expect(await screen.findByText(
      'No fue posible copiar el enlace. Usa el botón de verificación.',
    )).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Imprimir \/ guardar PDF/ }))
    expect(print).toHaveBeenCalled()
  })

  it('valida el archivo y los errores al subir evidencia adicional', async () => {
    obtenerSolicitud.mockResolvedValue({
      ...detalleBase,
      estadoCodigo: 'FALTA_EVIDENCIA',
      estadoNombre: 'Falta evidencia',
      certificadoDisponible: false,
      evaluacion: null,
      evidencias: [],
    })
    obtenerRequisitos.mockResolvedValue({
      evidencias: [{ idTipoEvidencia: 2, nombre: 'Etiqueta', cantidadMaxima: 1 }],
    })
    subirEvidencia.mockRejectedValueOnce(new ApiError('Fallo de subida', { status: 409 }))
    const user = userEvent.setup()
    renderWithAuth(<RequestDetailPage id="5" />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })
    await screen.findByText('El especialista solicitó más información')
    expect(await screen.findByRole('option', { name: 'Etiqueta' })).toBeInTheDocument()
    const formulario = screen.getByLabelText(/Imagen \(JPG, PNG o WEBP/).closest('form')

    fireEvent.submit(formulario)
    expect(await screen.findByText('Selecciona una imagen.')).toBeInTheDocument()

    await user.upload(
      screen.getByLabelText(/Imagen \(JPG, PNG o WEBP/),
      new File(['imagen'], 'etiqueta.png', { type: 'image/png' }),
    )
    fireEvent.submit(formulario)
    expect(await screen.findByText('Fallo de subida')).toBeInTheDocument()
  })

  it('muestra un borrador, datos mínimos y la ausencia de certificado', async () => {
    obtenerSolicitud.mockResolvedValue({
      ...detalleBase,
      esBorrador: true,
      estadoCodigo: 'BORRADOR',
      estadoNombre: 'Borrador',
      modelo: null,
      sku: null,
      numeroSerie: null,
      descripcion: null,
      especialista: null,
      evaluacion: null,
      certificadoDisponible: false,
      evidencias: [],
      seguimiento: [],
      resultadosEvaluacion: [],
    })
    renderWithAuth(<RequestDetailPage id="5" />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })

    expect(await screen.findByRole('link', { name: /Continuar borrador/ }))
      .toHaveAttribute('href', '/app/evaluaciones/nueva?borrador=5')
    expect(screen.getByText('Sin datos adicionales.')).toBeInTheDocument()
    expect(screen.getByText('Sin movimientos adicionales.')).toBeInTheDocument()
    expect(screen.getByText('Aún no hay especialista asignado.')).toBeInTheDocument()
    expect(screen.getByText('Todavía no hay evidencia adjunta.')).toBeInTheDocument()
  })

  it('tolera que el certificado no exista al consultar una solicitud finalizada', async () => {
    obtenerSolicitud.mockResolvedValue({
      ...detalleBase,
      certificadoDisponible: false,
    })
    obtenerCertificadoSolicitud.mockRejectedValue(new ApiError('No encontrado', { status: 404 }))
    renderWithAuth(<RequestDetailPage id="5" />, {
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })

    expect(await screen.findByRole('heading', { name: 'Producto de prueba' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: certificado.numeroCertificado }))
      .not.toBeInTheDocument()
    expect(screen.queryByText('No encontrado')).not.toBeInTheDocument()
    expect(screen.getByText('El certificado se habilitará cuando el especialista lo emita.'))
      .toBeInTheDocument()
  })
})
