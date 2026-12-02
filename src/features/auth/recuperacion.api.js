import { apiFetch } from '../../lib/api'

export function solicitarRecuperacion(correo) {
  return apiFetch('/sesiones/recuperacion', {
    method: 'POST',
    body: { correo },
  })
}

export function restablecerContrasena(token, contrasena) {
  return apiFetch('/sesiones/recuperacion/restablecer', {
    method: 'POST',
    body: { token, contrasena },
  })
}
