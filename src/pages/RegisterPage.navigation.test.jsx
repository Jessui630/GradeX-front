import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RegisterPage } from './RegisterPage'
import { renderWithAuth } from '../testing/renderWithAuth'

const mocks = vi.hoisted(() => ({ navigate: vi.fn() }))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => mocks.navigate }
})

describe('RegisterPage · navegación posterior al registro', () => {
  beforeEach(() => {
    mocks.navigate.mockReset()
  })

  it('informa un fallo de navegación sin afirmar que el registro falló', async () => {
    const user = userEvent.setup()
    const registrar = vi.fn().mockResolvedValue({ idUsuario: 3 })
    mocks.navigate.mockRejectedValue(new Error('navegación no disponible'))

    renderWithAuth(<RegisterPage />, { route: '/registro', auth: { registrar } })

    await user.type(screen.getByLabelText('Nombre completo'), 'Cuenta de prueba')
    await user.type(screen.getByLabelText('Correo electrónico'), 'cuenta@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'Contraseña de prueba 2026')
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'Contraseña de prueba 2026')
    await user.click(screen.getByRole('button', { name: /Crear cuenta/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La cuenta se creó correctamente, pero no pudimos completar la navegación.',
    )
    expect(screen.queryByText(/correo ya está registrado/i)).not.toBeInTheDocument()
    expect(registrar).toHaveBeenCalledTimes(1)
    expect(mocks.navigate).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /Crear cuenta/ })).toBeDisabled()
  })
})
