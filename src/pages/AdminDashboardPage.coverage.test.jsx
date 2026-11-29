import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AdminDashboardPage } from './AdminDashboardPage'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('./AdminAssignmentsPage', () => ({
  AdminAssignmentsPage: () => <div>Sección de asignaciones</div>,
}))
vi.mock('./AdminSpecialistsPage', () => ({
  AdminSpecialistsPage: () => <div>Sección de especialistas</div>,
}))
vi.mock('./AdminCatalogPage', () => ({
  AdminCatalogPage: () => <div>Sección de catálogo</div>,
}))

describe('AdminDashboardPage', () => {
  it('muestra asignaciones por defecto y cambia entre las secciones administrativas', async () => {
    const user = userEvent.setup()
    renderWithAuth(<AdminDashboardPage />)

    expect(screen.getByRole('heading', { name: 'Panel administrativo' })).toBeInTheDocument()
    expect(screen.getByText('Sección de asignaciones')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Asignaciones/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(screen.getByRole('button', { name: /Especialistas/ }))
    expect(screen.getByText('Sección de especialistas')).toBeInTheDocument()
    expect(screen.queryByText('Sección de asignaciones')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Especialistas/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(screen.getByRole('button', { name: /Catálogo/ }))
    expect(screen.getByText('Sección de catálogo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Catálogo/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(screen.getByRole('button', { name: /Asignaciones/ }))
    expect(screen.getByText('Sección de asignaciones')).toBeInTheDocument()
  })
})
