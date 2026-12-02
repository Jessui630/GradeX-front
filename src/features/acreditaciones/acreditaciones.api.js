import { apiBlob, apiFetch, apiUpload } from '../../lib/api'

export function obtenerMiAcreditacion() {
  return apiFetch('/especialista/acreditacion')
}

export function guardarPerfilEspecialista(datos) {
  return apiFetch('/especialista/acreditacion/perfil', {
    method: 'PUT',
    body: datos,
    csrf: true,
  })
}

export function subirDocumentoAcreditacion(formData) {
  return apiUpload('/especialista/acreditacion/documentos', formData)
}

export function eliminarDocumentoAcreditacion(idDocumento) {
  return apiFetch(`/especialista/acreditacion/documentos/${idDocumento}`, {
    method: 'DELETE',
    csrf: true,
  })
}

export function enviarAcreditacion() {
  return apiFetch('/especialista/acreditacion/enviar', { method: 'POST', csrf: true })
}

export function listarAcreditacionesAdmin({
  estado,
  idCategoria,
  buscar,
  pagina = 1,
  tamanoPagina = 15,
} = {}) {
  const parametros = new URLSearchParams({
    pagina: String(pagina),
    tamanoPagina: String(tamanoPagina),
  })
  if (estado) parametros.set('estado', estado)
  if (idCategoria) parametros.set('idCategoria', String(idCategoria))
  if (buscar) parametros.set('buscar', buscar)
  return apiFetch(`/administracion/acreditaciones?${parametros.toString()}`)
}

export function obtenerAcreditacionAdmin(idEspecialista) {
  return apiFetch(`/administracion/acreditaciones/${idEspecialista}`)
}

export function resolverAcreditacionAdmin(idEspecialista, accion, datos) {
  return apiFetch(`/administracion/acreditaciones/${idEspecialista}/${accion}`, {
    method: 'POST',
    body: datos,
    csrf: true,
  })
}

export function descargarDocumentoAcreditacion(idEspecialista, idDocumento, admin = false) {
  const ruta = admin
    ? `/administracion/acreditaciones/${idEspecialista}/documentos/${idDocumento}/archivo`
    : `/especialista/acreditacion/documentos/${idDocumento}/archivo`
  return apiBlob(ruta, { accept: 'application/pdf,image/*' })
}
