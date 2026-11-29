import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LoginPage } from './LoginPage'
import { renderWithAuth } from '../testing/renderWithAuth'

const mocks = vi.hoisted(() => ({ navigate: vi.fn() }))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => mocks.navigate }
})

describe('LoginPage · navegación posterior al inicio de sesión', () => {
  beforeEach(() => {
    mocks.navigate.mockReset()
  })

  it('informa un fallo de navegación sin atribuirlo a las credenciales', async () => {
    const user = userEvent.setup()
    const iniciarSesion = vi.fn().mockResolvedValue({ idUsuario: 7, roles: ['Solicitante'] })
    mocks.navigate.mockRejectedValue(new Error('navegación no disponible'))

    renderWithAuth(<LoginPage />, { route: '/login', auth: { iniciarSesion } })

    await user.type(screen.getByLabelText('Correo electrónico'), 'usuario@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'Contraseña de prueba 2026')
    await user.click(screen.getByRole('button', { name: /Entrar a GradeX/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tu sesión se inició correctamente, pero no pudimos completar la navegación.',
    )
    expect(screen.queryByText(/correo o la contraseña no son correctos/i)).not.toBeInTheDocument()
    expect(iniciarSesion).toHaveBeenCalledTimes(1)
    expect(mocks.navigate).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /Entrar a GradeX/ })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: /Entrar a GradeX/ }))
    expect(iniciarSesion).toHaveBeenCalledTimes(1)
    expect(mocks.navigate).toHaveBeenCalledTimes(1)
  })
})
