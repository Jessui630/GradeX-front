import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AdminSpecialistsPage } from './AdminSpecialistsPage'
import {
  actualizarEspecialista,
  buscarUsuariosEspecialista,
  crearEspecialista,
  listarCategoriasAdmin,
  listarCategoriaMarcas,
  listarEspecialistasAdmin,
} from '../features/administracion/administracion.api'
import { ApiError } from '../lib/ApiError'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../features/administracion/administracion.api', () => ({
  actualizarEspecialista: vi.fn(),
  buscarUsuariosEspecialista: vi.fn(),
  crearEspecialista: vi.fn(),
  listarCategoriasAdmin: vi.fn(),
  listarCategoriaMarcas: vi.fn(),
  listarEspecialistasAdmin: vi.fn(),
}))

const categorias = [
  { idCategoria: 1, nombre: 'Sneakers', activa: true },
  { idCategoria: 2, nombre: 'Ropa', activa: true },
  { idCategoria: 3, nombre: 'Inactiva', activa: false },
]

const especialistas = [
  {
    idEspecialista: 9,
    idUsuario: 3,
    nombre: 'Ana Especialista',
    correo: 'ana@example.com',
    estado: 'ACTIVO',
    aniosExperiencia: 5,
    biografia: 'Biografía',
    cargaActiva: 2,
    especialidades: [
      {
        idCategoria: 1,
        idMarca: 11,
        nivel: 'EXPERTO',
        categoria: 'Sneakers',
        marca: 'Marca Activa',
        activa: true,
      },
      {
        idCategoria: 2,
        idMarca: null,
        nivel: 'GENERAL',
        categoria: 'Ropa',
        marca: null,
        activa: false,
      },
    ],
  },
  {
    idEspecialista: 10,
    idUsuario: 4,
    nombre: 'Luis Especialista',
    correo: 'luis@example.com',
    estado: 'PENDIENTE',
    aniosExperiencia: null,
    biografia: null,
    cargaActiva: 0,
    especialidades: [],
  },
]

const candidatos = [
  {
    idUsuario: 5,
    nombreCompleto: 'Candidato Uno',
    correo: 'uno@example.com',
    activo: true,
    yaEsEspecialista: false,
  },
  {
    idUsuario: 6,
    nombreCompleto: 'Candidato Especialista',
    correo: 'dos@example.com',
    activo: true,
    yaEsEspecialista: true,
  },
  {
    idUsuario: 7,
    nombreCompleto: 'Candidato Inactivo',
    correo: 'tres@example.com',
    activo: false,
    yaEsEspecialista: false,
  },
]

const marcasCategoria = [
  { idMarca: 11, nombre: 'Marca Activa', activa: true },
  { idMarca: 12, nombre: 'Marca Inactiva', activa: false },
]

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('AdminSpecialistsPage · cobertura de flujos administrativos', () => {
  let listaEspecialistas

  beforeEach(() => {
    listaEspecialistas = [...especialistas]
    listarEspecialistasAdmin.mockReset().mockImplementation(async () => listaEspecialistas)
    listarCategoriasAdmin.mockReset().mockResolvedValue(categorias)
    listarCategoriaMarcas.mockReset().mockResolvedValue(marcasCategoria)
    buscarUsuariosEspecialista.mockReset().mockResolvedValue(candidatos)
    crearEspecialista.mockReset().mockImplementation(async () => {
      const creado = {
        idEspecialista: 11,
        idUsuario: 5,
        nombre: 'Candidato Uno',
        correo: 'uno@example.com',
        estado: 'PENDIENTE',
        aniosExperiencia: null,
        cargaActiva: 0,
        especialidades: [],
      }
      listaEspecialistas = [...listaEspecialistas, creado]
      return creado
    })
    actualizarEspecialista.mockReset().mockResolvedValue({
      idEspecialista: 9,
      nombre: 'Ana Especialista',
    })
  })

  it('carga el directorio y filtra categorías inactivas y especialidades inactivas', async () => {
    renderWithAuth(<AdminSpecialistsPage />)
    expect(await screen.findByRole('heading', { name: 'Especialistas acreditados' }))
      .toBeInTheDocument()
    expect(screen.getByText('2 especialistas')).toBeInTheDocument()
    expect(screen.getByText('Ana Especialista')).toBeInTheDocument()
    expect(screen.getByText('ana@example.com')).toBeInTheDocument()
    expect(screen.getByText(/Marca Activa/)).toBeInTheDocument()
    expect(screen.queryByText(/Ropa \(GENERAL\)/)).not.toBeInTheDocument()
    expect(screen.getByText('5 años · 2 asignaciones')).toBeInTheDocument()
    expect(screen.getByText('0 años · 0 asignaciones')).toBeInTheDocument()
    expect(screen.getByText('Sin áreas activas')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Sneakers' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Ropa' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Inactiva' })).not.toBeInTheDocument()
    expect(listarCategoriaMarcas).not.toHaveBeenCalled()
  })

  it('muestra carga, estado vacío y error inicial', async () => {
    const carga = deferred()
    listarEspecialistasAdmin.mockReturnValueOnce(carga.promise)
    const { unmount } = renderWithAuth(<AdminSpecialistsPage />)
    expect(screen.getByText('Cargando especialistas…')).toBeInTheDocument()
    carga.resolve([])
    expect(await screen.findByText('Sin especialistas')).toBeInTheDocument()
    unmount()

    listarEspecialistasAdmin.mockRejectedValueOnce(new ApiError('Servicio caído', { status: 503 }))
    renderWithAuth(<AdminSpecialistsPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Servicio caído')
  })

  it('busca usuarios, selecciona un candidato, limpia la selección y muestra errores', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminSpecialistsPage />)
    await screen.findByText('Ana Especialista')

    await user.click(screen.getByRole('button', { name: /Buscar/ }))
    expect(buscarUsuariosEspecialista).toHaveBeenCalledWith(undefined)

    await user.type(screen.getByLabelText('Buscar usuario por nombre o correo'), ' uno ')
    await user.click(screen.getByRole('button', { name: /Buscar/ }))
    expect(buscarUsuariosEspecialista).toHaveBeenLastCalledWith('uno')
    expect(await screen.findByText('Candidato Uno')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ya es especialista' })).toBeDisabled()
    expect(screen.getAllByRole('button', { name: 'Seleccionar' })[0]).toBeEnabled()
    expect(screen.getAllByRole('button', { name: 'Seleccionar' })[1]).toBeDisabled()

    await user.click(screen.getAllByRole('button', { name: 'Seleccionar' })[0])
    expect(await screen.findByText('Candidato Uno')).toBeInTheDocument()
    expect(screen.queryByText('Candidato Especialista')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Quitar usuario seleccionado' }))
    expect(screen.getByLabelText('Buscar usuario por nombre o correo')).toBeInTheDocument()

    buscarUsuariosEspecialista.mockRejectedValueOnce(new ApiError('Error de búsqueda', { status: 409 }))
    await user.click(screen.getByRole('button', { name: /Buscar/ }))
    expect(await screen.findByText('Error de búsqueda')).toBeInTheDocument()
  })

  it('valida usuario y especialidades, agrega áreas, evita duplicados y las elimina', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminSpecialistsPage />)
    await screen.findByText('Ana Especialista')

    await user.click(screen.getByRole('button', { name: /Acreditar especialista/ }))
    expect(screen.getByText('Selecciona un usuario para acreditar como especialista.'))
      .toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Buscar/ }))
    await user.click((await screen.findAllByRole('button', { name: 'Seleccionar' }))[0])
    await user.click(screen.getByRole('button', { name: /Acreditar especialista/ }))
    expect(screen.getByText('Agrega al menos un área de especialidad.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Agregar área/ }))
    expect(screen.getByText('Selecciona una categoría para el área de especialidad.'))
      .toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Categoría'), '1')
    expect(await screen.findByRole('option', { name: 'Marca Activa' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Marca Inactiva' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Marca (opcional)')).toBeEnabled()

    await user.selectOptions(screen.getByLabelText('Marca (opcional)'), '11')
    await user.selectOptions(screen.getByLabelText('Nivel'), 'EXPERTO')
    await user.click(screen.getByRole('button', { name: /Agregar área/ }))
    expect(screen.getByText('Sneakers · Marca Activa · EXPERTO')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Categoría'), '1')
    await user.selectOptions(screen.getByLabelText('Marca (opcional)'), '11')
    await user.click(screen.getByRole('button', { name: /Agregar área/ }))
    expect(screen.getByText('Esa área ya está agregada.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Quitar área' }))
    expect(screen.queryByText('Sneakers · Marca Activa · EXPERTO')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Categoría'), '2')
    await user.click(screen.getByRole('button', { name: /Agregar área/ }))
    expect(screen.getByText('Ropa · todas las marcas · GENERAL')).toBeInTheDocument()

    listarCategoriaMarcas.mockRejectedValueOnce(new Error('sin marcas'))
    await user.selectOptions(screen.getByLabelText('Categoría'), '1')
    await waitFor(() => expect(listarCategoriaMarcas).toHaveBeenCalledWith(1))
  })

  it('acredita un especialista, muestra conflicto y refresca el directorio', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminSpecialistsPage />)
    await screen.findByText('Ana Especialista')

    await user.click(screen.getByRole('button', { name: /Buscar/ }))
    await user.click((await screen.findAllByRole('button', { name: 'Seleccionar' }))[0])
    await user.selectOptions(screen.getByLabelText('Categoría'), '2')
    await user.click(screen.getByRole('button', { name: /Agregar área/ }))
    await user.type(screen.getByLabelText('Años de experiencia'), '7')
    await user.type(screen.getByLabelText('Biografía'), '  Nueva biografía  ')
    await user.selectOptions(screen.getByLabelText('Estado'), 'ACTIVO')
    await user.click(screen.getByRole('button', { name: /Acreditar especialista/ }))

    expect(crearEspecialista).toHaveBeenCalledWith({
      idUsuario: 5,
      estado: 'ACTIVO',
      aniosExperiencia: 7,
      biografia: 'Nueva biografía',
      especialidades: [{ idCategoria: 2, idMarca: null, nivel: 'GENERAL' }],
    })
    expect(await screen.findByText('Especialista acreditado: Candidato Uno.'))
      .toBeInTheDocument()
    expect(await screen.findByText('3 especialistas')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Buscar/ }))
    await user.click((await screen.findAllByRole('button', { name: 'Seleccionar' }))[0])
    await user.selectOptions(screen.getByLabelText('Categoría'), '2')
    await user.click(screen.getByRole('button', { name: /Agregar área/ }))
    crearEspecialista.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { especialidades: ['El área ya está asignada.'] },
    }))
    await user.click(screen.getByRole('button', { name: /Acreditar especialista/ }))
    expect(await screen.findByText('El área ya está asignada.')).toBeInTheDocument()
  })

  it('edita un especialista y permite cancelar la edición', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminSpecialistsPage />)
    await screen.findByText('Ana Especialista')

    await user.click(screen.getAllByRole('button', { name: 'Editar' })[0])
    expect(screen.getByRole('heading', { name: 'Actualizar especialista' })).toBeInTheDocument()
    expect(screen.getByLabelText('Años de experiencia')).toHaveValue(5)
    expect(screen.getByLabelText('Biografía')).toHaveValue('Biografía')
    expect(screen.getByText('Sneakers · Marca Activa · EXPERTO')).toBeInTheDocument()
    expect(screen.queryByText(/Ropa ·/)).not.toBeInTheDocument()

    await user.clear(screen.getByLabelText('Años de experiencia'))
    await user.type(screen.getByLabelText('Años de experiencia'), '8')
    await user.selectOptions(screen.getByLabelText('Estado'), 'SUSPENDIDO')
    await user.click(screen.getByRole('button', { name: /Guardar cambios/ }))

    expect(actualizarEspecialista).toHaveBeenCalledWith(9, {
      idUsuario: 3,
      estado: 'SUSPENDIDO',
      aniosExperiencia: 8,
      biografia: 'Biografía',
      especialidades: [{ idCategoria: 1, idMarca: 11, nivel: 'EXPERTO' }],
    })
    expect(await screen.findByText('Especialista actualizado.')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Editar' })[0])
    await user.click(screen.getByRole('button', { name: 'Cancelar edición' }))
    expect(screen.getByRole('heading', { name: 'Acreditar especialista' })).toBeInTheDocument()
  })

  it('maneja el error de marcas y los campos devueltos por el servidor', async () => {
    const user = userEvent.setup()
    listarCategoriaMarcas.mockRejectedValueOnce(new ApiError('Sin marcas', { status: 500 }))
    renderWithAuth(<AdminSpecialistsPage />)
    await screen.findByText('Ana Especialista')

    await user.click(screen.getByRole('button', { name: /Agregar área/ }))
    expect(screen.getByText('Selecciona una categoría para el área de especialidad.'))
      .toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Categoría'), '1')
    await waitFor(() => expect(listarCategoriaMarcas).toHaveBeenCalled())
    expect(screen.queryByRole('option', { name: 'Marca Activa' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Buscar/ }))
    await user.click((await screen.findAllByRole('button', { name: 'Seleccionar' }))[0])
    await user.click(screen.getByRole('button', { name: /Agregar área/ }))
    crearEspecialista.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { idUsuario: ['El usuario ya es especialista.'] },
    }))
    await user.click(screen.getByRole('button', { name: /Acreditar especialista/ }))
    expect(await screen.findByText('El usuario ya es especialista.')).toBeInTheDocument()
  })
})


