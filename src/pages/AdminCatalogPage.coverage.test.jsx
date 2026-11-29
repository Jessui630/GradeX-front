import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AdminCatalogPage } from './AdminCatalogPage'
import {
  actualizarCategoria,
  actualizarCriterio,
  actualizarMarca,
  actualizarRequisitos,
  crearCategoria,
  crearCriterio,
  crearMarca,
  listarCategoriasAdmin,
  listarCategoriaMarcas,
  listarCriterios,
  listarMarcasAdmin,
  listarTiposEvidenciaAdmin,
  obtenerRequisitosAdmin,
  vincularMarca,
} from '../features/administracion/administracion.api'
import { ApiError } from '../lib/ApiError'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../features/administracion/administracion.api', () => ({
  actualizarCategoria: vi.fn(),
  actualizarCriterio: vi.fn(),
  actualizarMarca: vi.fn(),
  actualizarRequisitos: vi.fn(),
  crearCategoria: vi.fn(),
  crearCriterio: vi.fn(),
  crearMarca: vi.fn(),
  listarCategoriasAdmin: vi.fn(),
  listarCategoriaMarcas: vi.fn(),
  listarCriterios: vi.fn(),
  listarMarcasAdmin: vi.fn(),
  listarTiposEvidenciaAdmin: vi.fn(),
  obtenerRequisitosAdmin: vi.fn(),
  vincularMarca: vi.fn(),
}))

const categoriaActiva = {
  idCategoria: 1,
  nombre: 'Sneakers',
  descripcion: 'Calzado',
  activa: true,
}

const categoriaInactiva = {
  idCategoria: 2,
  nombre: 'Ropa',
  descripcion: null,
  activa: false,
}

const marcas = [
  { idMarca: 11, nombre: 'Marca Uno', activa: true },
  { idMarca: 12, nombre: 'Marca Dos', activa: false },
]

const tipos = [
  { idTipoEvidencia: 21, nombre: 'Vista general', codigo: 'GENERAL' },
  { idTipoEvidencia: 22, nombre: 'Etiqueta', codigo: 'ETIQUETA' },
]

const criterios = [{
  idCriterio: 31,
  nombre: 'Condición',
  descripcion: 'Estado general',
  tipoDato: 'NUMERICO',
  obligatorio: true,
  orden: 1,
  activo: true,
  resultados: 2,
}]

const requisitos = {
  campos: [
    { campo: 'NOMBRE', obligatorio: true, longitudMaxima: 150, orden: 1 },
    { campo: 'MODELO', obligatorio: false, longitudMaxima: 80, orden: 2 },
    { campo: 'MARCA', obligatorio: true, longitudMaxima: null, orden: 8 },
  ],
  evidencias: [{
    idTipoEvidencia: 21,
    obligatorio: true,
    cantidadMinima: 1,
    cantidadMaxima: 2,
    orden: 1,
  }],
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

function getFormByHeading(name) {
  return screen.getByRole('heading', { name }).closest('form')
}

describe('AdminCatalogPage · cobertura de flujos administrativos', () => {
  let categoriasActuales
  let marcasActuales
  let criteriosActuales
  let requisitosActuales

  beforeEach(() => {
    categoriasActuales = [categoriaActiva, categoriaInactiva]
    marcasActuales = [...marcas]
    criteriosActuales = [...criterios]
    requisitosActuales = structuredClone(requisitos)

    listarCategoriasAdmin.mockReset().mockImplementation(async () => categoriasActuales)
    listarMarcasAdmin.mockReset().mockImplementation(async () => marcasActuales)
    listarTiposEvidenciaAdmin.mockReset().mockResolvedValue(tipos)
    listarCategoriaMarcas.mockReset().mockResolvedValue([{ idMarca: 11, activa: true }])
    listarCriterios.mockReset().mockImplementation(async () => criteriosActuales)
    obtenerRequisitosAdmin.mockReset().mockImplementation(async () => requisitosActuales)
    actualizarCategoria.mockReset().mockImplementation(async (id, datos) => {
      const actualizada = { idCategoria: id, ...datos }
      categoriasActuales = categoriasActuales.map((item) =>
        item.idCategoria === id ? actualizada : item)
      return actualizada
    })
    crearCategoria.mockReset().mockImplementation(async (datos) => {
      const creada = { idCategoria: 3, ...datos }
      categoriasActuales = [...categoriasActuales, creada]
      return creada
    })
    actualizarMarca.mockReset().mockImplementation(async (id, datos) => {
      const actualizada = { idMarca: id, ...datos }
      marcasActuales = marcasActuales.map((item) =>
        item.idMarca === id ? actualizada : item)
      return actualizada
    })
    crearMarca.mockReset().mockImplementation(async (datos) => {
      const creada = { idMarca: 13, ...datos }
      marcasActuales = [...marcasActuales, creada]
      return creada
    })
    vincularMarca.mockReset().mockResolvedValue(null)
    actualizarCriterio.mockReset().mockImplementation(async (id, datos) => {
      const actualizado = { idCriterio: id, ...datos, resultados: 2 }
      criteriosActuales = criteriosActuales.map((item) =>
        item.idCriterio === id ? actualizado : item)
      return actualizado
    })
    crearCriterio.mockReset().mockImplementation(async (idCategoria, datos) => {
      const creado = { idCriterio: 32, ...datos, resultados: 0 }
      criteriosActuales = [...criteriosActuales, creado]
      return creado
    })
    actualizarRequisitos.mockReset().mockImplementation(async (id, datos) => {
      requisitosActuales = {
        campos: datos.campos,
        evidencias: datos.evidencias,
      }
      return requisitosActuales
    })
  })

  it('carga el catálogo, selecciona la primera categoría activa y muestra sus datos', async () => {
    renderWithAuth(<AdminCatalogPage />, {
      usuario: { idUsuario: 1, roles: ['Administrador'] },
    })

    expect(await screen.findByRole('heading', { name: 'Catálogo' })).toBeInTheDocument()
    expect(screen.getByText('Sneakers')).toBeInTheDocument()
    expect(screen.getByText('Calzado')).toBeInTheDocument()
    expect(screen.getByText('Ropa')).toBeInTheDocument()
    expect(screen.getByText('Sin descripción')).toBeInTheDocument()
    expect(screen.getAllByText('Marca Uno').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Marca Dos').length).toBeGreaterThan(0)
    expect(await screen.findByText('Condición')).toBeInTheDocument()
    expect(screen.getByText('Vista general')).toBeInTheDocument()
    expect(screen.getByText('Evaluación de Sneakers')).toBeInTheDocument()
    expect(screen.getByText('Etiqueta')).toBeInTheDocument()
    expect(screen.getByText('Marca Dos (inactiva)')).toBeInTheDocument()
    expect(listarCategoriaMarcas).toHaveBeenCalledWith(1)
    expect(listarCriterios).toHaveBeenCalledWith(1)
    expect(obtenerRequisitosAdmin).toHaveBeenCalledWith(1)
    expect(screen.getByRole('checkbox', { name: 'Nombre' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Marca Uno' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Marca Dos/ })).toBeDisabled()
  })

  it('muestra el estado de carga y el estado vacío del catálogo', async () => {
    const carga = deferred()
    listarCategoriasAdmin.mockReturnValueOnce(carga.promise)
    renderWithAuth(<AdminCatalogPage />)

    expect(screen.getByText('Cargando catálogo…')).toBeInTheDocument()
    carga.resolve([])
    expect(await screen.findByRole('heading', { name: 'Catálogo' })).toBeInTheDocument()
    expect(screen.queryByText(/Evaluación de/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Nueva categoría' })).toBeInTheDocument()
    expect(screen.getByText('Nueva marca')).toBeInTheDocument()
  })

  it('muestra el error inicial y el error al cargar el detalle', async () => {
    listarCategoriasAdmin.mockRejectedValueOnce(new ApiError('Servicio caído', { status: 503 }))
    const { unmount } = renderWithAuth(<AdminCatalogPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Servicio caído')
    unmount()

    listarCategoriasAdmin.mockResolvedValue([categoriaActiva])
    listarCriterios.mockRejectedValueOnce(new ApiError('Sin detalle', { status: 409 }))
    renderWithAuth(<AdminCatalogPage />)
    expect(await screen.findByText('Sin detalle')).toBeInTheDocument()
  })

  it('crea y edita categorías, incluyendo el error de validación del servidor', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminCatalogPage />)
    await screen.findByText('Sneakers')

    const nueva = getFormByHeading('Nueva categoría')
    await user.type(within(nueva).getByLabelText('Nombre'), 'Nueva categoría')
    await user.type(within(nueva).getByLabelText('Descripción'), 'Descripción nueva')
    await user.click(within(nueva).getByRole('button', { name: /Guardar categoría/ }))

    expect(crearCategoria).toHaveBeenCalledWith({
      nombre: 'Nueva categoría',
      descripcion: 'Descripción nueva',
      activa: true,
    })
    expect(await screen.findByText('Categoría Nueva categoría guardada.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Nueva categoría' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar Sneakers' }))
    const edicion = getFormByHeading('Editar categoría')
    await user.clear(within(edicion).getByLabelText('Nombre'))
    await user.type(within(edicion).getByLabelText('Nombre'), 'Sneakers editada')
    await user.click(within(edicion).getByRole('button', { name: /Guardar categoría/ }))

    expect(actualizarCategoria).toHaveBeenCalledWith(1, {
      nombre: 'Sneakers editada',
      descripcion: 'Calzado',
      activa: true,
    })
    expect(await screen.findByText('Categoría Sneakers editada guardada.')).toBeInTheDocument()

    crearCategoria.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { nombre: ['La categoría ya existe.'] },
    }))
    const nueva2 = getFormByHeading('Nueva categoría')
    await user.type(within(nueva2).getByLabelText('Nombre'), 'Duplicada')
    await user.click(within(nueva2).getByRole('button', { name: /Guardar categoría/ }))
    expect(await screen.findByText('La categoría ya existe.')).toBeInTheDocument()
  })

  it('crea y edita marcas, alterna su vínculo y permite cancelar la edición', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminCatalogPage />)
    await screen.findAllByText('Marca Uno')

    const nuevaMarca = getFormByHeading('Nueva marca')
    await user.type(within(nuevaMarca).getByLabelText('Nombre'), 'Marca Nueva')
    await user.click(within(nuevaMarca).getByRole('button', { name: /Guardar marca/ }))
    expect(crearMarca).toHaveBeenCalledWith({ nombre: 'Marca Nueva', activa: true })
    expect(await screen.findByText('Marca Marca Nueva guardada.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar Marca Uno' }))
    const edicionMarca = getFormByHeading('Editar marca')
    await user.clear(within(edicionMarca).getByLabelText('Nombre'))
    await user.type(within(edicionMarca).getByLabelText('Nombre'), 'Marca Editada')
    await user.click(within(edicionMarca).getByRole('button', { name: /Guardar marca/ }))
    expect(actualizarMarca).toHaveBeenCalledWith(11, {
      nombre: 'Marca Editada',
      activa: true,
    })
    expect(await screen.findByText('Marca Marca Editada guardada.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar Marca Editada' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('heading', { name: 'Nueva marca' })).toBeInTheDocument()

    const vinculo = screen.getByRole('checkbox', { name: 'Marca Editada' })
    await user.click(vinculo)
    expect(vincularMarca).toHaveBeenCalledWith(1, 11, false)
    expect(await screen.findByText('Relación categoría-marca actualizada.')).toBeInTheDocument()
  })

  it('crea y edita criterios, muestra el estado vacío y propaga errores de campo', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminCatalogPage />)
    await screen.findByText('Condición')

    await user.click(screen.getByRole('button', { name: 'Editar Condición' }))
    const edicion = getFormByHeading('Editar criterio')
    await user.clear(within(edicion).getByLabelText('Nombre'))
    await user.type(within(edicion).getByLabelText('Nombre'), 'Condición editada')
    await user.selectOptions(within(edicion).getByLabelText('Tipo'), 'TEXTO')
    await user.clear(within(edicion).getByLabelText('Orden'))
    await user.type(within(edicion).getByLabelText('Orden'), '3')
    await user.click(within(edicion).getByRole('button', { name: /Guardar criterio/ }))

    expect(actualizarCriterio).toHaveBeenCalledWith(31, {
      nombre: 'Condición editada',
      descripcion: 'Estado general',
      tipoDato: 'TEXTO',
      obligatorio: true,
      orden: 3,
      activo: true,
    })
    expect(await screen.findByText('Criterio guardado.')).toBeInTheDocument()

    const nuevo = getFormByHeading('Nuevo criterio')
    await user.type(within(nuevo).getByLabelText('Nombre'), 'Nuevo criterio')
    await user.click(within(nuevo).getByRole('button', { name: /Guardar criterio/ }))
    expect(crearCriterio).toHaveBeenCalledWith(1, expect.objectContaining({
      nombre: 'Nuevo criterio',
      tipoDato: 'NUMERICO',
    }))
    expect(await screen.findByRole('heading', { name: 'Nuevo criterio' })).toBeInTheDocument()

    criteriosActuales = []
    listarCriterios.mockResolvedValueOnce([])
    await user.click(screen.getByText('Ropa').closest('button'))
    expect(await screen.findByText('Sin criterios')).toBeInTheDocument()

    crearCriterio.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { nombre: ['El criterio ya existe.'] },
    }))
    const fallo = getFormByHeading('Nuevo criterio')
    await user.type(within(fallo).getByLabelText('Nombre'), 'Duplicado')
    await user.click(within(fallo).getByRole('button', { name: /Guardar criterio/ }))
    expect(await screen.findByText('El criterio ya existe.')).toBeInTheDocument()
  })

  it('actualiza requisitos de campos y evidencia, y muestra sus errores', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminCatalogPage />)
    await screen.findByText('Campos del producto')

    const sku = screen.getByRole('checkbox', { name: 'SKU' })
    await user.click(sku)
    const filaSku = sku.closest('.requirement-row')
    await user.click(within(filaSku).getByRole('checkbox', { name: 'Obligatorio' }))
    await user.clear(within(filaSku).getByLabelText('Longitud máxima de SKU'))
    await user.type(within(filaSku).getByLabelText('Longitud máxima de SKU'), '50')

    const etiqueta = screen.getByRole('checkbox', { name: 'Etiqueta' })
    await user.click(etiqueta)
    const filaEtiqueta = etiqueta.closest('.requirement-row')
    await user.click(within(filaEtiqueta).getByRole('checkbox', { name: 'Obligatoria' }))
    await user.clear(within(filaEtiqueta).getByLabelText('Mínimo de Etiqueta'))
    await user.type(within(filaEtiqueta).getByLabelText('Mínimo de Etiqueta'), '1')

    await user.click(screen.getByRole('button', { name: /Guardar requisitos/ }))

    expect(actualizarRequisitos).toHaveBeenCalledWith(1, expect.objectContaining({
      campos: expect.arrayContaining([
        expect.objectContaining({ campo: 'SKU', obligatorio: true, longitudMaxima: 50 }),
        expect.objectContaining({ campo: 'NOMBRE', obligatorio: true }),
        expect.objectContaining({ campo: 'MARCA', longitudMaxima: null }),
      ]),
      evidencias: expect.arrayContaining([
        expect.objectContaining({ idTipoEvidencia: 22, obligatorio: true, cantidadMinima: 1 }),
      ]),
    }))
    expect(await screen.findByText('Requisitos de la categoría guardados.')).toBeInTheDocument()

    actualizarRequisitos.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { campos: ['Revisa la configuración de los campos.'] },
    }))
    await user.click(screen.getByRole('button', { name: /Guardar requisitos/ }))
    expect(await screen.findByText('Revisa la configuración de los campos.')).toBeInTheDocument()
  })

  it('selecciona otra categoría y muestra el cargador de detalle', async () => {
    const user = userEvent.setup()
    const detalle = deferred()
    listarCategoriaMarcas.mockImplementation((idCategoria) =>
      idCategoria === 2 ? detalle.promise : Promise.resolve([{ idMarca: 11, activa: true }]))
    renderWithAuth(<AdminCatalogPage />)
    await screen.findByText('Sneakers')

    await user.click(screen.getByText('Ropa').closest('button'))
    expect(await screen.findByText('Cargando criterios…')).toBeInTheDocument()
    expect(screen.getByText('Cargando requisitos…')).toBeInTheDocument()
    detalle.resolve([])
    await waitFor(() => expect(screen.queryByText('Cargando criterios…')).not.toBeInTheDocument())
  })

  it('gestiona errores de marcas y vínculos', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminCatalogPage />)
    await screen.findAllByText('Marca Uno')

    crearMarca.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { nombre: ['La marca ya existe.'] },
    }))
    const nueva = getFormByHeading('Nueva marca')
    await user.type(within(nueva).getByLabelText('Nombre'), 'Duplicada')
    await user.click(within(nueva).getByRole('button', { name: /Guardar marca/ }))
    expect(await screen.findByText('La marca ya existe.')).toBeInTheDocument()

    vincularMarca.mockRejectedValueOnce(new ApiError('No se pudo vincular', { status: 409 }))
    await user.click(screen.getByRole('checkbox', { name: 'Marca Uno' }))
    expect(await screen.findByText('No se pudo vincular')).toBeInTheDocument()
  })

  it('cancela la edición de categoría y criterio y cambia sus opciones', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminCatalogPage />)
    await screen.findByText('Condición')

    await user.click(screen.getByRole('button', { name: 'Editar Sneakers' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('heading', { name: 'Nueva categoría' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar Condición' }))
    const edicion = getFormByHeading('Editar criterio')
    await user.selectOptions(within(edicion).getByLabelText('Tipo'), 'BOOLEANO')
    await user.click(within(edicion).getByRole('checkbox', { name: 'Obligatorio' }))
    await user.click(within(edicion).getByRole('checkbox', { name: 'Activo' }))
    await user.type(within(edicion).getByLabelText('Descripción'), ' actualizada')
    await user.click(within(edicion).getByRole('button', { name: /Guardar criterio/ }))
    expect(actualizarCriterio).toHaveBeenCalledWith(31, expect.objectContaining({
      tipoDato: 'BOOLEANO',
      obligatorio: false,
      activo: false,
      descripcion: 'Estado general actualizada',
    }))
    expect(await screen.findByText('Criterio guardado.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar Condición' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('heading', { name: 'Nuevo criterio' })).toBeInTheDocument()
  })

  it('cambia el estado de una categoría y el máximo de una evidencia', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminCatalogPage />)
    await screen.findByText('Campos del producto')

    const activa = getFormByHeading('Nueva categoría').querySelector('input[type="checkbox"]')
    await user.click(activa)
    const nombreCategoria = getFormByHeading('Nueva categoría')
    await user.type(within(nombreCategoria).getByLabelText('Nombre'), 'Categoría inactiva')
    await user.click(within(nombreCategoria).getByRole('button', { name: /Guardar categoría/ }))
    expect(crearCategoria).toHaveBeenCalledWith(expect.objectContaining({
      nombre: 'Categoría inactiva',
      activa: false,
    }))

    const maximo = screen.getByLabelText('Máximo de Vista general')
    await user.clear(maximo)
    await user.type(maximo, '3')
    await user.click(screen.getByRole('button', { name: /Guardar requisitos/ }))
    expect(actualizarRequisitos).toHaveBeenCalledWith(1, expect.objectContaining({
      evidencias: [expect.objectContaining({ idTipoEvidencia: 21, cantidadMaxima: 3 })],
    }))
  })
})


