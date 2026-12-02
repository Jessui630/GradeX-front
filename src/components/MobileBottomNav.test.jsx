import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { MobileBottomNav } from './MobileBottomNav'
import { contarNoLeidas } from '../features/notificaciones/notificaciones.api'
import { renderWithAuth } from '../testing/renderWithAuth'

vi.mock('../features/notificaciones/notificaciones.api', () => ({
  contarNoLeidas: vi.fn(),
}))

const enlaces = [
  { to: '/app', label: 'Inicio', icon: 'layout-dashboard', end: true },
  { to: '/app/solicitudes', label: 'Solicitudes', icon: 'clipboard-list' },
  { to: '/app/notificaciones', label: 'Notificaciones', icon: 'bell' },
  { to: '/app/perfil', label: 'Perfil', icon: 'user-round' },
]

describe('MobileBottomNav', () => {
  beforeEach(() => {
    contarNoLeidas.mockReset().mockResolvedValue({ noLeidas: 3 })
  })

  it('muestra solo iconos, nombres accesibles y el estado activo', async () => {
    renderWithAuth(<MobileBottomNav enlaces={enlaces} />, { route: '/app' })

    expect(screen.getByRole('navigation', { name: 'Navegación principal móvil' }))
      .toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Solicitudes' })).not.toHaveTextContent('Solicitudes')
    expect(await screen.findByRole('link', { name: 'Notificaciones, 3 sin leer' }))
      .toBeInTheDocument()
  })
})
