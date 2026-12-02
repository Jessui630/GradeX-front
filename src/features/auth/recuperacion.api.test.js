import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({
  apiFetch: vi.fn().mockResolvedValue({ ok: true }),
}))

import { apiFetch } from '../../lib/api'
import { restablecerContrasena, solicitarRecuperacion } from './recuperacion.api'

describe('recuperacion.api', () => {
  beforeEach(() => apiFetch.mockClear())

  it('solicita un enlace genérico', async () => {
    await solicitarRecuperacion('persona@example.test')
    expect(apiFetch).toHaveBeenCalledWith('/sesiones/recuperacion', {
      method: 'POST',
      body: { correo: 'persona@example.test' },
    })
  })

  it('restablece con token y contraseña', async () => {
    await restablecerContrasena('token-123', 'Contrasena-Segura-2026!')
    expect(apiFetch).toHaveBeenCalledWith('/sesiones/recuperacion/restablecer', {
      method: 'POST',
      body: { token: 'token-123', contrasena: 'Contrasena-Segura-2026!' },
    })
  })
})
