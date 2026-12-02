import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Pagination } from './Pagination'
import { renderWithAuth } from '../testing/renderWithAuth'

describe('Pagination', () => {
  it('usa solo iconos con nombres accesibles y conserva el indicador', async () => {
    const user = userEvent.setup()
    const onAnterior = vi.fn()
    const onSiguiente = vi.fn()
    renderWithAuth(
      <Pagination
        ariaLabel="Paginación de prueba"
        onAnterior={onAnterior}
        onSiguiente={onSiguiente}
        pagina={2}
        sustantivo="solicitudes"
        total={40}
        totalPaginas={4}
      />,
    )

    expect(screen.queryByText('Anterior')).not.toBeInTheDocument()
    expect(screen.queryByText('Siguiente')).not.toBeInTheDocument()
    expect(screen.getByText(/Página 2 de 4 · 40 solicitudes/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Anterior' }))
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(onAnterior).toHaveBeenCalledTimes(1)
    expect(onSiguiente).toHaveBeenCalledTimes(1)
  })

  it('deshabilita las flechas en los extremos', () => {
    renderWithAuth(
      <Pagination
        ariaLabel="Paginación de prueba"
        onAnterior={() => {}}
        onSiguiente={() => {}}
        pagina={1}
        totalPaginas={1}
      />,
    )

    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
  })
})
