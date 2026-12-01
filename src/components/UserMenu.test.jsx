import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UserMenu } from './UserMenu'

const usuario = {
  nombreCompleto: 'Ana Pérez',
  correo: 'ana@example.com',
  roles: ['Solicitante', 'Especialista'],
}

describe('UserMenu', () => {
  it('abre el menú, muestra la identidad y cierra la sesión', async () => {
    const user = userEvent.setup()
    const onLogout = vi.fn()
    render(<UserMenu onLogout={onLogout} saliendo={false} usuario={usuario} />)

    const disparador = screen.getByRole('button', { name: 'Menú de cuenta' })
    expect(disparador).toHaveAttribute('aria-expanded', 'false')
    await user.click(disparador)

    expect(disparador).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menu', { name: 'Cuenta' })).toBeInTheDocument()
    expect(screen.getByText('ana@example.com')).toBeInTheDocument()
    expect(screen.getAllByText('Solicitante · Especialista').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('menuitem', { name: 'Cerrar sesión' }))
    expect(onLogout).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('se cierra al hacer clic fuera y con Escape, devolviendo el foco al botón', async () => {
    const user = userEvent.setup()
    render(<UserMenu onLogout={vi.fn()} saliendo={false} usuario={usuario} />)
    const disparador = screen.getByRole('button', { name: 'Menú de cuenta' })

    await user.click(disparador)
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(disparador)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(disparador).toHaveFocus()

    await user.click(disparador)
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('deshabilita el cierre mientras la sesión está saliendo', async () => {
    const user = userEvent.setup()
    render(<UserMenu onLogout={vi.fn()} saliendo usuario={usuario} />)

    await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }))
    expect(screen.getByRole('menuitem', { name: 'Saliendo…' })).toBeDisabled()
  })

  it('tolera un usuario incompleto', async () => {
    const user = userEvent.setup()
    render(<UserMenu onLogout={vi.fn()} saliendo={false} usuario={null} />)

    await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.queryByText('ana@example.com')).not.toBeInTheDocument()
  })
})

