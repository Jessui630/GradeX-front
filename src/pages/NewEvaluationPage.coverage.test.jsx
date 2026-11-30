import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NewEvaluationPage } from './NewEvaluationPage'
import {
  listarCategorias,
  listarMarcas,
  obtenerRequisitos,
} from '../features/catalog/catalog.api'
import {
  crearSolicitud,
  enviarSolicitud,
  obtenerSolicitud,
  subirEvidencia,
} from '../features/solicitudes/solicitudes.api'
import { ApiError } from '../lib/ApiError'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../components/EvidencePreview', () => ({
  EvidencePreview: ({ evidencia }) => <span>Vista previa {evidencia.nombre}</span>,
}))
vi.mock('../features/catalog/catalog.api', () => ({
  listarCategorias: vi.fn(),
  listarMarcas: vi.fn(),
  obtenerRequisitos: vi.fn(),
}))
vi.mock('../features/solicitudes/solicitudes.api', () => ({
  crearSolicitud: vi.fn(),
  enviarSolicitud: vi.fn(),
  obtenerSolicitud: vi.fn(),
  subirEvidencia: vi.fn(),
}))

const categorias = [
  { idCategoria: 1, nombre: 'Sneakers', descripcion: 'Calzado' },
  { idCategoria: 2, nombre: 'Ropa', descripcion: null },
]

const requisitos = {
  campos: [
    { campo: 'NOMBRE', obligatorio: true, longitudMaxima: 150 },
    { campo: 'MARCA', obligatorio: true, longitudMaxima: null },
    { campo: 'MODELO', obligatorio: false, longitudMaxima: 20 },
  ],
  evidencias: [
    {
      idTipoEvidencia: 21,
      nombre: 'Vista general',
      obligatorio: true,
      cantidadMinima: 1,
      cantidadMaxima: 1,
      orden: 1,
    },
    {
      idTipoEvidencia: 22,
      nombre: 'Etiqueta',
      obligatorio: false,
      cantidadMinima: 0,
      cantidadMaxima: 2,
      orden: 2,
    },
  ],
}

const marcas = [{ idMarca: 11, nombre: 'Marca Uno' }]

const borrador = {
  idSolicitud: 5,
  folio: 'SOL-5',
  estadoCodigo: 'BORRADOR',
  estadoNombre: 'Borrador',
  esBorrador: true,
  idCategoria: 1,
  idMarca: 11,
  nombreProducto: 'Producto guardado',
  modelo: 'Modelo',
  sku: 'SKU-1',
  numeroSerie: '',
  imei: '',
  accesorios: '',
  descripcion: 'Descripción',
  observaciones: '',
  evidencias: [],
}

const archivoPng = new File(['imagen'], 'foto.png', { type: 'image/png' })

function configurarBase() {
  listarCategorias.mockReset().mockResolvedValue(categorias)
  listarMarcas.mockReset().mockResolvedValue(marcas)
  obtenerRequisitos.mockReset().mockResolvedValue(requisitos)
  crearSolicitud.mockReset().mockResolvedValue(borrador)
  enviarSolicitud.mockReset().mockResolvedValue({
    idSolicitud: 5,
    folio: 'SOL-5',
    estadoCodigo: 'PENDIENTE_ASIGNACION',
    estadoNombre: 'Pendiente de asignación',
  })
  obtenerSolicitud.mockReset().mockResolvedValue(borrador)
  subirEvidencia.mockReset().mockResolvedValue({
    idEvidencia: 31,
    idTipoEvidencia: 21,
    nombre: 'Foto',
    nombreOriginal: 'foto.png',
  })
}

async function seleccionarSneakers(user) {
  await user.click(await screen.findByRole('button', { name: /Sneakers/ }))
  expect(await screen.findByRole('heading', { name: 'Datos del producto' })).toBeInTheDocument()
}

async function completarProducto(user, { marca = true } = {}) {
  await user.type(screen.getByLabelText(/Nombre del producto/), 'Producto nuevo')
  await user.type(screen.getByLabelText(/Modelo/), 'Modelo M')
  await user.type(screen.getByLabelText(/SKU/), 'SKU-9')
  if (marca) await user.selectOptions(screen.getByLabelText(/Marca/), '11')
  await user.click(screen.getByRole('button', { name: /Continuar a evidencia/ }))
}

describe('NewEvaluationPage · flujos de evaluación', () => {
  beforeEach(configurarBase)

  it('carga categorías y muestra el error de carga y el reintento', async () => {
    listarCategorias.mockRejectedValueOnce(new ApiError('Catálogo no disponible', { status: 409 }))
    const usuario = userEvent.setup()
    const { unmount } = renderWithAuth(<NewEvaluationPage />)

    expect(await screen.findByText('No pudimos cargar las categorías')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('button', { name: /Sneakers/ })).toBeInTheDocument()
    unmount()

    listarCategorias.mockResolvedValueOnce([])
    renderWithAuth(<NewEvaluationPage />)
    expect(await screen.findByText('No hay categorías disponibles')).toBeInTheDocument()
  })

  it('selecciona categoría, valida el producto y muestra el error al cargar marcas', async () => {
    const user = userEvent.setup()
    listarMarcas.mockRejectedValueOnce(new ApiError('Marcas no disponibles', { status: 409 }))
    renderWithAuth(<NewEvaluationPage />)
    await user.click(await screen.findByRole('button', { name: /Sneakers/ }))
    expect(await screen.findByText('Marcas no disponibles')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Datos del producto' })).not.toBeInTheDocument()
  })

  it('valida obligatorios y marca, y crea el borrador con los datos reales', async () => {
    const user = userEvent.setup()
    renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)

    await user.click(screen.getByRole('button', { name: /Continuar a evidencia/ }))
    expect(await screen.findByText('Nombre del producto es obligatorio.')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Nombre del producto/), 'Producto nuevo')
    await user.click(screen.getByRole('button', { name: /Continuar a evidencia/ }))
    expect(await screen.findByText('Selecciona una marca.')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText(/Marca/), '11')
    await user.type(screen.getByLabelText(/Modelo/), 'Modelo M')
    await user.type(screen.getByLabelText(/SKU/), 'SKU-9')
    await user.type(screen.getByLabelText('Observaciones'), 'Observaciones')
    await user.click(screen.getByRole('button', { name: /Continuar a evidencia/ }))

    expect(crearSolicitud).toHaveBeenCalledWith({
      idCategoria: 1,
      idMarca: 11,
      nombre: 'Producto nuevo',
      modelo: 'Modelo M',
      sku: 'SKU-9',
      numeroSerie: null,
      imei: null,
      accesorios: null,
      descripcion: null,
      observaciones: 'Observaciones',
    }, expect.any(String))
    expect(await screen.findByRole('heading', { name: 'Adjunta la evidencia' })).toBeInTheDocument()
  })

  it('muestra errores de campo y generales al crear la solicitud', async () => {
    const user = userEvent.setup()
    renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)
    crearSolicitud.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { idCategoria: ['La categoría ya no está disponible.'] },
    }))
    await completarProducto(user)
    expect(await screen.findByText('La categoría ya no está disponible.')).toBeInTheDocument()
  })

  it('sube evidencia válida, permite revisar y enviar la solicitud', async () => {
    const user = userEvent.setup()
    const { container } = renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)
    await completarProducto(user)
    await screen.findByRole('heading', { name: 'Adjunta la evidencia' })
    expect(screen.getByRole('button', { name: /Revisar solicitud/ })).toBeDisabled()

    const input = container.querySelector('#evidencia-21')
    fireEvent.change(input, { target: { files: [archivoPng] } })
    expect(subirEvidencia).toHaveBeenCalledWith(5, 21, archivoPng, undefined)
    expect(await screen.findByText('Vista previa Foto')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Revisar solicitud/ })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: /Revisar solicitud/ }))
    expect(await screen.findByRole('heading', { name: 'Revisa antes de enviar' })).toBeInTheDocument()
    expect(screen.getByText('Producto nuevo')).toBeInTheDocument()
    expect(screen.getByText('Marca Uno')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Enviar solicitud/ }))
    expect(enviarSolicitud).toHaveBeenCalledWith(5)
    expect(await screen.findByRole('heading', { name: 'Tu evaluación ya está en cola.' }))
      .toBeInTheDocument()
    expect(screen.getByText('SOL-5')).toBeInTheDocument()
  })

  it('rechaza archivos inválidos, vacíos o demasiado grandes y errores de subida', async () => {
    const user = userEvent.setup()
    const { container } = renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)
    await completarProducto(user)
    await screen.findByRole('heading', { name: 'Adjunta la evidencia' })
    const input = container.querySelector('#evidencia-21')

    fireEvent.change(input, { target: { files: [new File(['texto'], 'foto.txt', { type: 'text/plain' })] } })
    expect(await screen.findByText('Solo se permiten imágenes JPG, PNG o WEBP.')).toBeInTheDocument()

    fireEvent.change(input, { target: { files: [new File([], 'vacia.png', { type: 'image/png' })] } })
    expect(await screen.findByText('La imagen debe pesar entre 1 byte y 8 MB.')).toBeInTheDocument()

    const grande = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'grande.png', {
      type: 'image/png',
    })
    fireEvent.change(input, { target: { files: [grande] } })
    expect(await screen.findByText('La imagen debe pesar entre 1 byte y 8 MB.')).toBeInTheDocument()

    subirEvidencia.mockRejectedValueOnce(new ApiError('No se pudo subir', { status: 409 }))
    fireEvent.change(input, { target: { files: [archivoPng] } })
    expect(await screen.findByText('No se pudo subir')).toBeInTheDocument()
  })

  it('carga un borrador existente, bloquea el cambio de categoría y permite continuar', async () => {
    const user = userEvent.setup()
    obtenerSolicitud.mockResolvedValue({
      ...borrador,
      esBorrador: true,
      evidencias: [{
        idEvidencia: 31,
        idTipoEvidencia: 21,
        nombre: 'Foto',
        nombreOriginal: 'foto.png',
      }],
    })
    renderWithAuth(
      <NewEvaluationPage />,
      { route: '/app/evaluaciones/nueva?borrador=5' },
    )

    expect(await screen.findByRole('heading', { name: 'Adjunta la evidencia' })).toBeInTheDocument()
    expect(screen.getByText(/Borrador/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Revisar solicitud/ })).toBeEnabled()
    expect(crearSolicitud).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Producto' }))
    expect(screen.getByRole('heading', { name: 'Datos del producto' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Nombre del producto/)).toBeDisabled()
  })

  it('rechaza un borrador ya enviado y permite reintentar categorías', async () => {
    obtenerSolicitud.mockResolvedValue({ ...borrador, esBorrador: false })
    const { unmount } = renderWithAuth(
      <NewEvaluationPage />,
      { route: '/app/evaluaciones/nueva?borrador=5' },
    )
    expect(await screen.findByText(
      'Esta solicitud ya fue enviada. Puedes consultarla en Mis solicitudes.',
    )).toBeInTheDocument()
    unmount()

    listarCategorias.mockRejectedValueOnce(new ApiError('Fallo de catálogo', { status: 409 }))
    renderWithAuth(<NewEvaluationPage />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    listarCategorias.mockResolvedValueOnce(categorias)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('button', { name: /Sneakers/ })).toBeInTheDocument()
  })

  it('valida longitudes, observaciones y marca obligatoria sin marcas', async () => {
    const user = userEvent.setup()
    listarMarcas.mockResolvedValueOnce([])
    renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)
    fireEvent.change(screen.getByLabelText(/Nombre del producto/), {
      target: { value: 'x'.repeat(151) },
    })
    fireEvent.change(screen.getByLabelText('Observaciones'), {
      target: { value: 'x'.repeat(1001) },
    })
    await user.click(screen.getByRole('button', { name: /Continuar a evidencia/ }))
    expect(await screen.findByText(/admite hasta 150 caracteres/)).toBeInTheDocument()
    expect(await screen.findByText(/La categoría exige marca, pero no tiene marcas disponibles/))
      .toBeInTheDocument()
    expect(crearSolicitud).not.toHaveBeenCalled()
  })

  it('muestra el error al reintentar la carga de categorías', async () => {
    const user = userEvent.setup()
    listarCategorias
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new ApiError('Catálogo caído', { status: 409 }))
    renderWithAuth(<NewEvaluationPage />)
    await screen.findByText('No hay categorías disponibles')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Catálogo caído')).toBeInTheDocument()
  })

  it('muestra el error al confirmar el envío de la solicitud', async () => {
    const user = userEvent.setup()
    const { container } = renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)
    await completarProducto(user)
    await screen.findByRole('heading', { name: 'Adjunta la evidencia' })

    await user.upload(container.querySelector('#evidencia-21'), archivoPng)
    await user.click(await screen.findByRole('button', { name: /Revisar solicitud/ }))
    enviarSolicitud.mockRejectedValueOnce(new ApiError('No se pudo enviar', { status: 409 }))
    await user.click(screen.getByRole('button', { name: /Enviar solicitud/ }))
    expect(await screen.findByText('No se pudo enviar')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Revisa antes de enviar' })).toBeInTheDocument()
  })

  it('reutiliza la misma clave de idempotencia al reintentar el borrador', async () => {
    const user = userEvent.setup()
    renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)

    crearSolicitud.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { idCategoria: ['La categoría ya no está disponible.'] },
    }))
    await completarProducto(user)
    expect(await screen.findByText('La categoría ya no está disponible.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Continuar a evidencia/ }))
    expect(await screen.findByRole('heading', { name: 'Adjunta la evidencia' })).toBeInTheDocument()

    const claves = crearSolicitud.mock.calls.map(([, clave]) => clave)
    expect(claves).toHaveLength(2)
    expect(claves[0]).toBe(claves[1])
  })

  it('crea una sola solicitud ante dos submits en el mismo turno', async () => {
    const user = userEvent.setup()
    let resolver
    const pendiente = new Promise((resolve) => { resolver = resolve })
    crearSolicitud.mockReturnValueOnce(pendiente)
    renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)
    await user.type(screen.getByLabelText(/Nombre del producto/), 'Producto nuevo')
    await user.selectOptions(screen.getByLabelText(/Marca/), '11')
    const boton = screen.getByRole('button', { name: /Continuar a evidencia/ })

    await act(async () => {
      boton.click()
      boton.click()
    })

    expect(crearSolicitud).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolver(borrador)
      await Promise.resolve()
    })
    expect(await screen.findByRole('heading', { name: 'Adjunta la evidencia' })).toBeInTheDocument()
  })

  it('sube una sola evidencia ante dos selecciones en el mismo turno', async () => {
    const user = userEvent.setup()
    let resolver
    const pendiente = new Promise((resolve) => { resolver = resolve })
    const { container } = renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)
    await completarProducto(user)
    await screen.findByRole('heading', { name: 'Adjunta la evidencia' })
    subirEvidencia.mockReturnValueOnce(pendiente)
    const input = container.querySelector('#evidencia-21')

    await act(async () => {
      fireEvent.change(input, { target: { files: [archivoPng] } })
      fireEvent.change(input, { target: { files: [archivoPng] } })
    })

    expect(subirEvidencia).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolver({
        idEvidencia: 31,
        idTipoEvidencia: 21,
        nombre: 'Foto',
        nombreOriginal: 'foto.png',
      })
      await Promise.resolve()
    })
    expect(await screen.findByText('Vista previa Foto')).toBeInTheDocument()
  })

  it('permite subir evidencias de tipos distintos en paralelo', async () => {
    const user = userEvent.setup()
    const diferido = () => {
      let resolver
      const promise = new Promise((resolve) => { resolver = resolve })
      return { promise, resolver }
    }
    const vistaGeneral = diferido()
    const etiqueta = diferido()
    subirEvidencia.mockImplementation((idSolicitud, idTipo) => (
      idTipo === 21 ? vistaGeneral.promise : etiqueta.promise
    ))
    const { container } = renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)
    await completarProducto(user)
    await screen.findByRole('heading', { name: 'Adjunta la evidencia' })

    await act(async () => {
      fireEvent.change(container.querySelector('#evidencia-21'), {
        target: { files: [archivoPng] },
      })
      fireEvent.change(container.querySelector('#evidencia-22'), {
        target: { files: [archivoPng] },
      })
    })

    expect(subirEvidencia).toHaveBeenCalledTimes(2)
    await act(async () => {
      vistaGeneral.resolver({
        idEvidencia: 31,
        idTipoEvidencia: 21,
        nombre: 'Foto general',
        nombreOriginal: 'foto.png',
      })
      etiqueta.resolver({
        idEvidencia: 32,
        idTipoEvidencia: 22,
        nombre: 'Foto etiqueta',
        nombreOriginal: 'foto.png',
      })
      await Promise.resolve()
    })
    expect(await screen.findByText('Vista previa Foto general')).toBeInTheDocument()
    expect(await screen.findByText('Vista previa Foto etiqueta')).toBeInTheDocument()
  })

  it('envía una sola solicitud ante dos eventos en el mismo turno', async () => {
    const user = userEvent.setup()
    const { container } = renderWithAuth(<NewEvaluationPage />)
    await seleccionarSneakers(user)
    await completarProducto(user)
    await screen.findByRole('heading', { name: 'Adjunta la evidencia' })
    await user.upload(container.querySelector('#evidencia-21'), archivoPng)
    await user.click(await screen.findByRole('button', { name: /Revisar solicitud/ }))
    await screen.findByRole('heading', { name: 'Revisa antes de enviar' })

    let resolver
    const pendiente = new Promise((resolve) => { resolver = resolve })
    enviarSolicitud.mockReturnValueOnce(pendiente)
    const boton = screen.getByRole('button', { name: /Enviar solicitud/ })

    await act(async () => {
      boton.click()
      boton.click()
    })

    expect(enviarSolicitud).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolver({
        idSolicitud: 5,
        folio: 'SOL-5',
        estadoCodigo: 'PENDIENTE_ASIGNACION',
        estadoNombre: 'Pendiente de asignación',
      })
      await Promise.resolve()
    })
    expect(await screen.findByRole('heading', { name: 'Tu evaluación ya está en cola.' }))
      .toBeInTheDocument()
  })

  it('ignora la respuesta de una categoría anterior si llega después', async () => {
    const user = userEvent.setup()
    const diferido = () => {
      let resolver
      const promise = new Promise((resolve) => { resolver = resolve })
      return { promise, resolver }
    }
    const sneakersMarcas = diferido()
    const sneakersRequisitos = diferido()
    const ropaMarcas = diferido()
    const ropaRequisitos = diferido()
    listarMarcas.mockImplementation((id) => (
      id === 1 ? sneakersMarcas.promise : ropaMarcas.promise
    ))
    obtenerRequisitos.mockImplementation((id) => (
      id === 1 ? sneakersRequisitos.promise : ropaRequisitos.promise
    ))

    renderWithAuth(<NewEvaluationPage />)
    await user.click(await screen.findByRole('button', { name: /Sneakers/ }))
    await user.click(screen.getByRole('button', { name: /Ropa/ }))

    await act(async () => {
      ropaMarcas.resolver([{ idMarca: 22, nombre: 'Marca Ropa' }])
      ropaRequisitos.resolver({ campos: [], evidencias: [] })
      await Promise.resolve()
    })
    expect(await screen.findByRole('heading', { name: 'Datos del producto' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Marca Ropa' })).toBeInTheDocument()

    await act(async () => {
      sneakersMarcas.resolver([{ idMarca: 11, nombre: 'Marca Sneakers' }])
      sneakersRequisitos.resolver({ campos: [], evidencias: [] })
      await Promise.resolve()
    })
    expect(screen.queryByRole('option', { name: 'Marca Sneakers' })).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Marca Ropa' })).toBeInTheDocument()
  })

  it('ignora un error de categoría anterior si llega después', async () => {
    const user = userEvent.setup()
    const diferido = () => {
      let resolver
      let rechazar
      const promise = new Promise((resolve, reject) => {
        resolver = resolve
        rechazar = reject
      })
      return { promise, resolver, rechazar }
    }
    const sneakersMarcas = diferido()
    const sneakersRequisitos = diferido()
    const ropaMarcas = diferido()
    const ropaRequisitos = diferido()
    listarMarcas.mockImplementation((id) => (
      id === 1 ? sneakersMarcas.promise : ropaMarcas.promise
    ))
    obtenerRequisitos.mockImplementation((id) => (
      id === 1 ? sneakersRequisitos.promise : ropaRequisitos.promise
    ))

    renderWithAuth(<NewEvaluationPage />)
    await user.click(await screen.findByRole('button', { name: /Sneakers/ }))
    await user.click(screen.getByRole('button', { name: /Ropa/ }))

    await act(async () => {
      ropaMarcas.resolver([{ idMarca: 22, nombre: 'Marca Ropa' }])
      ropaRequisitos.resolver(requisitos)
      await Promise.resolve()
    })
    expect(await screen.findByRole('heading', { name: 'Datos del producto' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Marca Ropa' })).toBeInTheDocument()

    await act(async () => {
      sneakersMarcas.rechazar(new ApiError('Error antiguo', { status: 503 }))
      sneakersRequisitos.rechazar(new ApiError('Error antiguo', { status: 503 }))
      await Promise.resolve()
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Marca Ropa' })).toBeInTheDocument()
  })

  it('no transiciona si el borrador se desmonta durante la carga de categoría', async () => {
    const diferido = () => {
      let resolver
      const promise = new Promise((resolve) => { resolver = resolve })
      return { promise, resolver }
    }
    const marcasDiferidas = diferido()
    const requisitosDiferidos = diferido()
    listarMarcas.mockReturnValueOnce(marcasDiferidas.promise)
    obtenerRequisitos.mockReturnValueOnce(requisitosDiferidos.promise)

    const { unmount } = renderWithAuth(
      <NewEvaluationPage />,
      { route: '/app/evaluaciones/nueva?borrador=5' },
    )
    await waitFor(() => expect(listarMarcas).toHaveBeenCalledTimes(1))
    unmount()

    await act(async () => {
      marcasDiferidas.resolver(marcas)
      requisitosDiferidos.resolver(requisitos)
      await Promise.resolve()
    })
    expect(listarMarcas).toHaveBeenCalledTimes(1)
  })

  it('bloquea una recarga same-turn y permite completar la vigente', async () => {
    listarCategorias.mockRejectedValueOnce(new ApiError('Catálogo no disponible', { status: 503 }))
    let resolver
    const pendiente = new Promise((resolve) => { resolver = resolve })
    listarCategorias.mockReturnValueOnce(pendiente)

    renderWithAuth(<NewEvaluationPage />)
    const boton = await screen.findByRole('button', { name: 'Reintentar' })
    await act(async () => {
      boton.click()
      boton.click()
    })

    expect(listarCategorias).toHaveBeenCalledTimes(2)
    await act(async () => {
      resolver(categorias)
      await Promise.resolve()
    })
    expect(await screen.findByRole('button', { name: /Sneakers/ })).toBeInTheDocument()
  })

})



