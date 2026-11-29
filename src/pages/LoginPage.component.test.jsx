import { describe, expect, it, vi } from 'vitest'
import { Route, Routes } from 'react-router-dom'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LoginPage } from './LoginPage'
import { ApiError } from '../lib/ApiError'
import { renderWithAuth } from '../testing/renderWithAuth'

function RutasLogin() {
  return (
    <Routes>
      <Route element={<LoginPage />} path="/login" />
      <Route element={<div>Panel autenticado</div>} path="/app" />
    </Routes>
  )
}

describe('LoginPage', () => {
  it('valida los campos obligatorios antes de enviar', async () => {
    const user = userEvent.setup()
    renderWithAuth(<RutasLogin />, { route: '/login' })

    await user.click(screen.getByRole('button', { name: /Entrar a GradeX/ }))

    expect(await screen.findByText('Escribe tu correo electrónico.')).toBeInTheDocument()
    expect(screen.getByText('Escribe tu contraseña.')).toBeInTheDocument()
  })

  it('inicia sesión y navega al panel', async () => {
    const user = userEvent.setup()
    const iniciarSesion = vi.fn().mockResolvedValue({
      idUsuario: 7,
      nombreCompleto: 'Usuario',
      roles: ['Solicitante'],
    })
    renderWithAuth(<RutasLogin />, { route: '/login', auth: { iniciarSesion } })

    await user.type(screen.getByLabelText('Correo electrónico'), ' usuario@example.com ')
    await user.type(screen.getByLabelText('Contraseña'), 'Contraseña de prueba 2026')
    await user.click(screen.getByRole('button', { name: /Entrar a GradeX/ }))

    expect(iniciarSesion).toHaveBeenCalledWith({
      correo: 'usuario@example.com',
      contrasena: 'Contraseña de prueba 2026',
    })
    expect(await screen.findByText('Panel autenticado')).toBeInTheDocument()
  })

  it('muestra un mensaje seguro cuando las credenciales no coinciden', async () => {
    const user = userEvent.setup()
    const iniciarSesion = vi.fn().mockRejectedValue(
      new ApiError('El correo o la contraseña no son correctos.', { status: 401 }),
    )
    renderWithAuth(<RutasLogin />, { route: '/login', auth: { iniciarSesion } })

    await user.type(screen.getByLabelText('Correo electrónico'), 'usuario@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'Contraseña de prueba 2026')
    await user.click(screen.getByRole('button', { name: /Entrar a GradeX/ }))

    expect(await screen.findByRole('alert'))
      .toHaveTextContent('El correo o la contraseña no son correctos.')
  })

  it('muestra un mensaje seguro ante un error de red', async () => {
    const user = userEvent.setup()
    const iniciarSesion = vi.fn().mockRejectedValue(
      new ApiError('Failed to fetch', { status: 0 }),
    )
    renderWithAuth(<RutasLogin />, { route: '/login', auth: { iniciarSesion } })

    await user.type(screen.getByLabelText('Correo electrónico'), 'usuario@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'Contraseña de prueba 2026')
    await user.click(screen.getByRole('button', { name: /Entrar a GradeX/ }))

    expect(await screen.findByRole('alert'))
      .toHaveTextContent('No fue posible conectar con el servidor.')
    expect(screen.getByRole('button', { name: /Entrar a GradeX/ })).toBeEnabled()
  })

  it('realiza una única autenticación ante dos submits en el mismo turno', async () => {
    const user = userEvent.setup()
    let resolver
    const pendiente = new Promise((resolve) => { resolver = resolve })
    const iniciarSesion = vi.fn().mockReturnValue(pendiente)
    renderWithAuth(<RutasLogin />, { route: '/login', auth: { iniciarSesion } })

    await user.type(screen.getByLabelText('Correo electrónico'), 'usuario@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'Contraseña de prueba 2026')
    const boton = screen.getByRole('button', { name: /Entrar a GradeX/ })

    await act(async () => {
      boton.click()
      boton.click()
    })

    expect(iniciarSesion).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolver({ idUsuario: 7, roles: ['Solicitante'] })
      await Promise.resolve()
    })
    expect(await screen.findByText('Panel autenticado')).toBeInTheDocument()
  })

  it('permite un reintento legítimo tras credenciales rechazadas', async () => {
    const user = userEvent.setup()
    const iniciarSesion = vi.fn()
      .mockRejectedValueOnce(new ApiError('Credenciales inválidas', { status: 401 }))
      .mockResolvedValueOnce({ idUsuario: 7, roles: ['Solicitante'] })
    renderWithAuth(<RutasLogin />, { route: '/login', auth: { iniciarSesion } })

    await user.type(screen.getByLabelText('Correo electrónico'), 'usuario@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'Contraseña de prueba 2026')
    await user.click(screen.getByRole('button', { name: /Entrar a GradeX/ }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Entrar a GradeX/ }))
    expect(await screen.findByText('Panel autenticado')).toBeInTheDocument()
    expect(iniciarSesion).toHaveBeenCalledTimes(2)
  })

  it('redirige al panel si ya existe una sesión', () => {
    renderWithAuth(<RutasLogin />, {
      route: '/login',
      usuario: { idUsuario: 1, roles: ['Solicitante'] },
    })
    expect(screen.getByText('Panel autenticado')).toBeInTheDocument()
  })
})
