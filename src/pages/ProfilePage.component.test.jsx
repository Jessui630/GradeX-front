import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ProfilePage } from './ProfilePage'
import {
  actualizarPerfil,
  cambiarContrasena,
  obtenerPerfil,
} from '../features/perfil/perfil.api'
import { ApiError } from '../lib/ApiError'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../features/perfil/perfil.api', () => ({
  obtenerPerfil: vi.fn(),
  actualizarPerfil: vi.fn(),
  cambiarContrasena: vi.fn(),
}))

const perfil = {
  idUsuario: 1,
  nombreCompleto: 'Usuario de prueba',
  correo: 'usuario@example.com',
  recibirNotificaciones: true,
  roles: ['Solicitante'],
  fechaCreacion: '2026-11-01T00:00:00Z',
}

function RutasPerfil() {
  return (
    <Routes>
      <Route element={<ProfilePage />} path="/app/perfil" />
      <Route element={<div>Pantalla de acceso</div>} path="/login" />
    </Routes>
  )
}

describe('ProfilePage', () => {
  beforeEach(() => {
    obtenerPerfil.mockReset().mockResolvedValue(perfil)
    actualizarPerfil.mockReset().mockResolvedValue({
      ...perfil,
      nombreCompleto: 'Usuario actualizado',
      recibirNotificaciones: false,
    })
    cambiarContrasena.mockReset().mockResolvedValue(null)
  })

  it('carga y actualiza los datos permitidos', async () => {
    const user = userEvent.setup()
    const refrescarSesion = vi.fn().mockResolvedValue({})
    renderWithAuth(<RutasPerfil />, {
      route: '/app/perfil',
      usuario: perfil,
      auth: { refrescarSesion },
    })

    expect(await screen.findByRole('heading', { name: 'Perfil' })).toBeInTheDocument()
    expect(screen.queryByText('Roles protegidos')).not.toBeInTheDocument()
    expect(screen.queryByText(/escalamiento de privilegios/i)).not.toBeInTheDocument()
    const nombre = screen.getByLabelText('Nombre completo')
    await user.clear(nombre)
    await user.type(nombre, 'Usuario actualizado')
    await user.click(screen.getByLabelText(/Recibir notificaciones/))
    await user.click(screen.getByRole('button', { name: /Guardar cambios/ }))

    expect(actualizarPerfil).toHaveBeenCalledWith({
      nombreCompleto: 'Usuario actualizado',
      recibirNotificaciones: false,
    })
    expect(refrescarSesion).toHaveBeenCalled()
    expect(await screen.findByText('Datos del perfil actualizados.')).toBeInTheDocument()
  })

  it('impide cambiar la contraseña si la confirmación no coincide', async () => {
    const user = userEvent.setup()
    renderWithAuth(<RutasPerfil />, {
      route: '/app/perfil',
      usuario: perfil,
    })

    await screen.findByRole('heading', { name: 'Perfil' })
    await user.type(screen.getByLabelText('Contraseña actual'), 'Actual segura 2026!')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'Nueva segura 2026!')
    await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'Otra distinta 2026!')
    await user.click(screen.getByRole('button', { name: /Actualizar contraseña/ }))

    expect(await screen.findByText('La confirmación no coincide.')).toBeInTheDocument()
    expect(cambiarContrasena).not.toHaveBeenCalled()
  })

  it('cambia la contraseña, cierra la sesión y navega al acceso', async () => {
    const user = userEvent.setup()
    const cerrarSesion = vi.fn().mockResolvedValue(undefined)
    renderWithAuth(<RutasPerfil />, {
      route: '/app/perfil',
      usuario: perfil,
      auth: { cerrarSesion },
    })

    await screen.findByRole('heading', { name: 'Perfil' })
    await user.type(screen.getByLabelText('Contraseña actual'), 'Actual segura 2026!')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'Nueva segura 2026!')
    await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'Nueva segura 2026!')
    await user.click(screen.getByRole('button', { name: /Actualizar contraseña/ }))

    expect(cambiarContrasena).toHaveBeenCalledWith({
      contrasenaActual: 'Actual segura 2026!',
      contrasenaNueva: 'Nueva segura 2026!',
    })
    expect(cerrarSesion).toHaveBeenCalled()
    expect(await screen.findByText('Pantalla de acceso')).toBeInTheDocument()
  })

  it('muestra el error de carga y usa los datos de la sesión como respaldo', async () => {
    obtenerPerfil.mockRejectedValueOnce(new ApiError('Perfil no disponible', { status: 503 }))
    renderWithAuth(<RutasPerfil />, {
      route: '/app/perfil',
      usuario: perfil,
    })

    expect(await screen.findByText('Perfil no disponible')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Perfil' })).toBeInTheDocument()
    expect(screen.getAllByText('Usuario de prueba').length).toBeGreaterThan(0)
  })

  it('muestra errores de validación del perfil y del servidor', async () => {
    const user = userEvent.setup()
    actualizarPerfil.mockRejectedValueOnce(new ApiError('Conflicto', {
      status: 409,
      errors: { nombreCompleto: ['El nombre ya está en uso.'] },
    }))
    renderWithAuth(<RutasPerfil />, {
      route: '/app/perfil',
      usuario: perfil,
      auth: { refrescarSesion: vi.fn().mockResolvedValue({}) },
    })
    await screen.findByRole('heading', { name: 'Perfil' })
    await user.clear(screen.getByLabelText('Nombre completo'))
    await user.type(screen.getByLabelText('Nombre completo'), 'Nombre inválido')
    await user.click(screen.getByRole('button', { name: /Guardar cambios/ }))
    expect(await screen.findByText('El nombre ya está en uso.')).toBeInTheDocument()

    actualizarPerfil.mockRejectedValueOnce(new ApiError('Servicio caído', { status: 503 }))
    await user.click(screen.getByRole('button', { name: /Guardar cambios/ }))
    expect(await screen.findByText('Servicio caído')).toBeInTheDocument()
  })

  it('muestra el error de contraseña y navega aunque falle el cierre de sesión', async () => {
    const user = userEvent.setup()
    cambiarContrasena.mockRejectedValueOnce(new ApiError('Contraseña incorrecta', {
      status: 409,
      errors: { contrasenaActual: ['La contraseña actual no coincide.'] },
    }))
    const cerrarSesion = vi.fn().mockRejectedValue(new Error('sin red'))
    renderWithAuth(<RutasPerfil />, {
      route: '/app/perfil',
      usuario: perfil,
      auth: { cerrarSesion },
    })
    await screen.findByRole('heading', { name: 'Perfil' })
    await user.type(screen.getByLabelText('Contraseña actual'), 'Actual segura 2026!')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'Nueva segura 2026!')
    await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'Nueva segura 2026!')
    await user.click(screen.getByRole('button', { name: /Actualizar contraseña/ }))
    expect(await screen.findByText('La contraseña actual no coincide.')).toBeInTheDocument()

    cambiarContrasena.mockResolvedValueOnce(null)
    await user.click(screen.getByRole('button', { name: /Actualizar contraseña/ }))
    expect(cerrarSesion).toHaveBeenCalled()
    expect(await screen.findByText('Pantalla de acceso')).toBeInTheDocument()
  })

  it('expone tema, instalación y cierre de sesión desde el perfil', async () => {
    const user = userEvent.setup()
    const cerrarSesion = vi.fn().mockResolvedValue(undefined)
    renderWithAuth(<RutasPerfil />, {
      route: '/app/perfil',
      usuario: perfil,
      auth: { cerrarSesion },
    })

    await screen.findByRole('heading', { name: 'Perfil' })
    expect(screen.getByRole('button', { name: /Activar modo (claro|oscuro)/ }))
      .toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Instalar GradeX/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(cerrarSesion).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Pantalla de acceso')).toBeInTheDocument()
  })
})
