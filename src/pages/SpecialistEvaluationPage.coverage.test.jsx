import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { SpecialistEvaluationPage } from './SpecialistEvaluationPage'
import { obtenerRequisitos } from '../features/catalog/catalog.api'
import {
  emitirCertificado,
  finalizarEvaluacion,
  guardarEvaluacion,
  obtenerArchivoEvidencia,
  obtenerAsignacion,
  solicitarEvidencia,
} from '../features/especialista/especialista.api'
import { ApiError } from '../lib/ApiError'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../components/EvidencePreview', () => ({
  EvidencePreview: ({ evidencia }) => <span>Evidencia {evidencia.nombre}</span>,
}))
vi.mock('../components/CertificateQr', () => ({
  CertificateQr: () => <span>QR del certificado</span>,
}))
vi.mock('../features/catalog/catalog.api', () => ({
  obtenerRequisitos: vi.fn(),
}))
vi.mock('../features/especialista/especialista.api', () => ({
  emitirCertificado: vi.fn(),
  finalizarEvaluacion: vi.fn(),
  guardarEvaluacion: vi.fn(),
  obtenerArchivoEvidencia: vi.fn(),
  obtenerAsignacion: vi.fn(),
  solicitarEvidencia: vi.fn(),
}))

const criterios = [
  {
    idCriterio: 1,
    nombre: 'Condición',
    descripcion: 'Estado general',
    tipoDato: 'NUMERICO',
    obligatorio: true,
    orden: 1,
  },
  {
    idCriterio: 2,
    nombre: 'Comentario',
    descripcion: null,
    tipoDato: 'TEXTO',
    obligatorio: false,
    orden: 2,
  },
  {
    idCriterio: 3,
    nombre: '¿Conserva caja?',
    descripcion: null,
    tipoDato: 'BOOLEANO',
    obligatorio: true,
    orden: 3,
  },
]

const asignacionBase = {
  idSolicitud: 5,
  folio: 'SOL-5',
  nombreProducto: 'Producto de prueba',
  modelo: 'Modelo M',
  sku: 'SKU-1',
  numeroSerie: null,
  imei: null,
  accesorios: 'Caja',
  descripcion: 'Descripción',
  observaciones: 'Observaciones del solicitante',
  idCategoria: 1,
  categoria: 'Sneakers',
  marca: 'Marca Uno',
  estadoCodigo: 'ASIGNADA',
  estadoNombre: 'Asignada',
  fechaSolicitud: '2026-11-25T01:00:00Z',
  puedeEvaluar: true,
  puedeSolicitarEvidencia: true,
  puedeEmitirCertificado: false,
  evidencias: [{
    idEvidencia: 7,
    idTipoEvidencia: 21,
    nombre: 'Foto frontal',
    descripcion: 'Vista general',
  }],
  criterios,
  evaluacion: {
    conditionGrade: 8,
    technicalHealth: 80,
    observacionesGenerales: 'Observaciones',
    resultados: [
      { idCriterio: 1, valorNumerico: 9, valorTexto: null, valorBooleano: null, observacion: 'Bien' },
      { idCriterio: 2, valorTexto: 'Comentario previo', valorNumerico: null, valorBooleano: null },
      { idCriterio: 3, valorBooleano: true, valorNumerico: null, valorTexto: null },
    ],
  },
  certificado: null,
}

function renderPage(ruta = '/app/especialista/asignaciones/5') {
  return renderWithAuth(
    <Routes>
      <Route
        element={<SpecialistEvaluationPage />}
        path="/app/especialista/asignaciones/:id"
      />
    </Routes>,
    {
      route: ruta,
      usuario: { idUsuario: 2, roles: ['Especialista'] },
    },
  )
}

describe('SpecialistEvaluationPage · cobertura de evaluación', () => {
  beforeEach(() => {
    obtenerAsignacion.mockReset().mockResolvedValue(asignacionBase)
    obtenerRequisitos.mockReset().mockResolvedValue({
      evidencias: [{ idTipoEvidencia: 21, nombre: 'Vista general' }],
    })
    guardarEvaluacion.mockReset().mockResolvedValue({})
    finalizarEvaluacion.mockReset().mockResolvedValue({})
    solicitarEvidencia.mockReset().mockResolvedValue(null)
    emitirCertificado.mockReset().mockResolvedValue({})
    obtenerArchivoEvidencia.mockReset()
  })

  it('carga la asignación, muestra el producto, evidencia y criterios', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Producto de prueba' })).toBeInTheDocument()
    expect(screen.getByText(/Sneakers/)).toBeInTheDocument()
    expect(screen.getByText(/Marca Uno/)).toBeInTheDocument()
    expect(screen.getByText('Modelo M')).toBeInTheDocument()
    expect(screen.getByText('Caja')).toBeInTheDocument()
    expect(screen.getByText('Evidencia Foto frontal')).toBeInTheDocument()
    expect(screen.getByLabelText('Condition Grade (0-10) *')).toHaveValue(8)
    expect(screen.getByLabelText('Technical Health (0-100)')).toHaveValue(80)
    expect(screen.getByLabelText('Dictamen *')).toHaveValue('')
    expect(screen.getByLabelText('Valor de Condición')).toHaveValue(9)
    expect(screen.getByLabelText('Valor de Comentario')).toHaveValue('Comentario previo')
    expect(screen.getByLabelText('Valor de ¿Conserva caja?')).toHaveValue('true')
    expect(screen.getByLabelText('Observación de Condición')).toHaveValue('Bien')
  })

  it('muestra estados de carga, error de carga, reintento e id inválido', async () => {
    obtenerAsignacion.mockRejectedValueOnce(new ApiError('Asignación no disponible', { status: 503 }))
    const user = userEvent.setup()
    const { unmount } = renderPage()
    expect(await screen.findByText('No pudimos cargar la asignación')).toBeInTheDocument()
    expect(screen.getByText('Asignación no disponible')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { name: 'Producto de prueba' })).toBeInTheDocument()
    unmount()

    renderPage('/app/especialista/asignaciones/0')
    expect(await screen.findByText('La asignación indicada no es válida.')).toBeInTheDocument()
  })

  it('guarda el borrador con los criterios y muestra el error del servidor', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Producto de prueba' })

    await user.clear(screen.getByLabelText('Condition Grade (0-10) *'))
    await user.type(screen.getByLabelText('Condition Grade (0-10) *'), '7.5')
    await user.clear(screen.getByLabelText('Valor de Condición'))
    await user.type(screen.getByLabelText('Valor de Condición'), '8')
    await user.clear(screen.getByLabelText('Valor de Comentario'))
    await user.type(screen.getByLabelText('Valor de Comentario'), '  Texto  ')
    await user.selectOptions(screen.getByLabelText('Valor de ¿Conserva caja?'), 'false')
    await user.click(screen.getByRole('button', { name: /Guardar borrador/ }))

    expect(guardarEvaluacion).toHaveBeenCalledWith(5, expect.objectContaining({
      conditionGrade: 7.5,
      technicalHealth: 80,
      resultados: expect.arrayContaining([
        expect.objectContaining({ idCriterio: 1, valorNumerico: 8 }),
        expect.objectContaining({ idCriterio: 2, valorTexto: 'Texto' }),
        expect.objectContaining({ idCriterio: 3, valorBooleano: false }),
      ]),
    }))
    expect(await screen.findByText('Borrador de evaluación guardado.')).toBeInTheDocument()

    finalizarEvaluacion.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { 'criterios.1': ['La condición no es válida.'] },
    }))
    await user.click(screen.getByRole('button', { name: /Finalizar evaluación/ }))
    expect(await screen.findByText('Selecciona un dictamen antes de finalizar la evaluación.'))
      .toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Dictamen *'), 'AUTENTICO')
    await user.click(screen.getByRole('button', { name: /Finalizar evaluación/ }))
    expect(await screen.findByText('La condición no es válida.')).toBeInTheDocument()
  })

  it('valida la calificación de condición y finaliza con todos los datos', async () => {
    const user = userEvent.setup()
    obtenerAsignacion.mockResolvedValue({
      ...asignacionBase,
      evaluacion: null,
    })
    renderPage()
    await screen.findByRole('heading', { name: 'Producto de prueba' })

    await user.selectOptions(screen.getByLabelText('Dictamen *'), 'NO_AUTENTICO')
    await user.click(screen.getByRole('button', { name: /Finalizar evaluación/ }))
    expect(await screen.findByText('Registra la calificación de condición antes de finalizar.'))
      .toBeInTheDocument()

    await user.type(screen.getByLabelText('Condition Grade (0-10) *'), '6')
    await user.type(screen.getByLabelText('Valor de Condición'), '4')
    await user.type(screen.getByLabelText('Valor de Comentario'), 'Texto final')
    await user.selectOptions(screen.getByLabelText('Valor de ¿Conserva caja?'), 'false')
    await user.click(screen.getByRole('button', { name: /Finalizar evaluación/ }))

    expect(finalizarEvaluacion).toHaveBeenCalledWith(5, expect.objectContaining({
      dictamen: 'NO_AUTENTICO',
      conditionGrade: 6,
      technicalHealth: null,
      observacionesGenerales: null,
      resultados: expect.arrayContaining([
        expect.objectContaining({ idCriterio: 1, valorNumerico: 4 }),
        expect.objectContaining({ idCriterio: 2, valorTexto: 'Texto final' }),
        expect.objectContaining({ idCriterio: 3, valorBooleano: false }),
      ]),
    }))
    expect(await screen.findByText(
      'Evaluación finalizada. El dictamen ya está disponible para el solicitante.',
    )).toBeInTheDocument()
  })

  it('solicita evidencia adicional, valida la descripción y muestra su error', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Producto de prueba' })

    await user.click(screen.getByRole('button', { name: /Solicitar evidencia/ }))
    expect(screen.getByText('Describe la evidencia adicional que necesitas.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('¿Qué evidencia necesitas?'), '  Foto trasera  ')
    await user.selectOptions(screen.getByLabelText('Tipo de evidencia (opcional)'), '21')
    await user.click(screen.getByRole('button', { name: /Solicitar evidencia/ }))
    expect(solicitarEvidencia).toHaveBeenCalledWith(5, {
      idTipoEvidencia: 21,
      descripcion: 'Foto trasera',
    })
    expect(await screen.findByText(
      'Solicitud de evidencia registrada. El solicitante recibió el aviso.',
    )).toBeInTheDocument()

    solicitarEvidencia.mockRejectedValueOnce(new ApiError('No se pudo solicitar', { status: 409 }))
    await user.type(screen.getByLabelText('¿Qué evidencia necesitas?'), 'Otra')
    await user.click(screen.getByRole('button', { name: /Solicitar evidencia/ }))
    expect(await screen.findByText('No se pudo solicitar')).toBeInTheDocument()
  })

  it('muestra una evaluación finalizada, emite el certificado y maneja errores', async () => {
    const user = userEvent.setup()
    const certificadoEmitido = {
      numeroCertificado: 'GX-2026-1',
      estadoNombre: 'Vigente',
      dictamen: 'AUTENTICO',
      fechaEmision: '2026-11-25T03:10:00Z',
      qrToken: 'token-qr',
    }
    const finalizada = {
      ...asignacionBase,
      puedeEvaluar: false,
      puedeSolicitarEvidencia: false,
      puedeEmitirCertificado: true,
      evaluacion: {
        ...asignacionBase.evaluacion,
        fechaFin: '2026-11-25T03:00:00Z',
        dictamen: 'AUTENTICO',
      },
    }
    obtenerAsignacion
      .mockResolvedValueOnce(finalizada)
      .mockResolvedValue({ ...finalizada, certificado: certificadoEmitido })
    emitirCertificado.mockResolvedValue(certificadoEmitido)
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Producto de prueba' })).toBeInTheDocument()
    expect(screen.getByText('Finalizada')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Guardar borrador/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Condition Grade (0-10) *')).toBeDisabled()
    expect(screen.getByLabelText('Dictamen *')).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /Emitir certificado/ }))
    expect(emitirCertificado).toHaveBeenCalledWith(5)
    expect(await screen.findByText('Certificado emitido correctamente.')).toBeInTheDocument()
    expect(screen.getByText('GX-2026-1')).toBeInTheDocument()
    expect(screen.getByText('QR del certificado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ver enlace público/ }))
      .toHaveAttribute('href', '/verificar/token-qr')

    emitirCertificado.mockRejectedValueOnce(new ApiError('No se pudo emitir', { status: 409 }))
    await user.click(screen.getByRole('button', { name: /Emitir certificado/ }))
    expect(await screen.findByText('No se pudo emitir')).toBeInTheDocument()
  })

  it('muestra estados sin criterios, sin evidencia y un certificado existente', async () => {
    obtenerAsignacion.mockResolvedValue({
      ...asignacionBase,
      evidencias: [],
      criterios: [],
      evaluacion: null,
      certificado: {
        numeroCertificado: 'GX-EXISTENTE',
        estadoNombre: 'Vigente',
        dictamen: 'INCONCLUSO',
        fechaEmision: '2026-11-25T03:10:00Z',
        qrToken: 'qr-existente',
      },
    })
    renderPage()
    expect(await screen.findByText('La categoría no tiene criterios configurados. Puedes registrar las observaciones generales y el dictamen.'))
      .toBeInTheDocument()
    expect(screen.getByText('La solicitud no tiene evidencia activa.')).toBeInTheDocument()
    expect(screen.getByText('GX-EXISTENTE')).toBeInTheDocument()
    expect(screen.getAllByText('Inconcluso').length).toBeGreaterThan(0)
  })

  it('deshabilita la evaluación cuando el especialista no tiene permiso', async () => {
    obtenerAsignacion.mockResolvedValue({
      ...asignacionBase,
      puedeEvaluar: false,
      puedeSolicitarEvidencia: false,
      evaluacion: null,
    })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Producto de prueba' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Guardar borrador/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Finalizar evaluación/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Solicitar al solicitante')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Condition Grade (0-10) *')).toBeDisabled()
    expect(screen.getByLabelText('Technical Health (0-100)')).toBeDisabled()
    expect(screen.getByLabelText('Observaciones generales')).toBeDisabled()
  })

  it('aplica los requisitos que resuelven antes del desmontaje', async () => {
    let resolver
    obtenerRequisitos.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve }))
    const { unmount } = renderPage()
    await screen.findByRole('heading', { name: 'Producto de prueba' })

    await act(async () => {
      resolver({ evidencias: [{ idTipoEvidencia: 99, nombre: 'Tardía' }] })
      await Promise.resolve()
    })

    expect(await screen.findByRole('option', { name: 'Tardía' })).toBeInTheDocument()
    unmount()
  })

  it('ignora los requisitos que resuelven después del desmontaje', async () => {
    let resolver
    obtenerRequisitos.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve }))
    const { unmount } = renderPage()
    await screen.findByRole('heading', { name: 'Producto de prueba' })

    unmount()
    await act(async () => {
      resolver({ evidencias: [{ idTipoEvidencia: 99, nombre: 'Tardía' }] })
      await Promise.resolve()
    })

    expect(obtenerRequisitos).toHaveBeenCalled()
  })
})

