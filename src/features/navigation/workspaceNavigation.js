import { ROLE, tieneRol } from '../auth/roles'

const resumen = { to: '/app', label: 'Resumen', icon: 'layout-dashboard', end: true }
const nueva = { to: '/app/evaluaciones/nueva', label: 'Nueva evaluación', icon: 'file-plus' }
const solicitudes = { to: '/app/solicitudes', label: 'Mis solicitudes', icon: 'clipboard-list' }
const certificados = { to: '/app/certificados', label: 'Mis certificados', icon: 'award' }
const evaluaciones = { to: '/app/especialista', label: 'Asignaciones', icon: 'clipboard-check', end: true }
const acreditacion = { to: '/app/especialista/acreditacion', label: 'Mi acreditación', icon: 'badge-check' }
const administracion = { to: '/app/administracion', label: 'Administración', icon: 'shield-check' }
const notificaciones = { to: '/app/notificaciones', label: 'Notificaciones', icon: 'bell' }
const perfil = { to: '/app/perfil', label: 'Perfil', icon: 'user-round' }

function deduplicar(enlaces) {
  return [...new Map(enlaces.map((enlace) => [enlace.to, enlace])).values()]
}

export function enlacesEscritorio(usuario, especialistaAcreditado) {
  const enlaces = [resumen]
  if (tieneRol(usuario, ROLE.SOLICITANTE)) {
    enlaces.push(nueva, solicitudes, certificados)
  }
  if (tieneRol(usuario, ROLE.ESPECIALISTA)) {
    if (especialistaAcreditado) enlaces.push(evaluaciones)
    enlaces.push(acreditacion)
  }
  if (tieneRol(usuario, ROLE.ADMINISTRADOR)) {
    enlaces.push(administracion)
  }
  enlaces.push(perfil)
  return deduplicar(enlaces)
}

export function enlacesMoviles(usuario, especialistaAcreditado) {
  if (tieneRol(usuario, ROLE.ADMINISTRADOR)) {
    return [resumen, administracion, notificaciones, perfil]
  }
  if (tieneRol(usuario, ROLE.ESPECIALISTA)) {
    return deduplicar([
      resumen,
      ...(especialistaAcreditado ? [evaluaciones] : []),
      acreditacion,
      notificaciones,
      perfil,
    ])
  }
  if (tieneRol(usuario, ROLE.SOLICITANTE)) {
    return [resumen, solicitudes, nueva, notificaciones, perfil]
  }
  return [resumen, notificaciones, perfil]
}
