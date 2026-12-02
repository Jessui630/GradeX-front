import { useEffect, useState } from 'react'
import { obtenerArchivoEvidencia } from '../features/solicitudes/solicitudes.api'
import { Icon } from './Icon'

export function EvidencePreview({
  idSolicitud,
  evidencia,
  className = '',
  cargarArchivo = obtenerArchivoEvidencia,
}) {
  const [url, setUrl] = useState(null)
  const [error, setError] = useState(false)
  const idEvidencia = evidencia?.idEvidencia
  const nombreVisible = evidencia?.nombreOriginal ?? evidencia?.nombre ?? 'Evidencia'

  useEffect(() => {
    if (!idSolicitud || !idEvidencia) return undefined

    let activo = true
    let objectUrl
    const controlador = new AbortController()

    cargarArchivo(idSolicitud, idEvidencia, controlador.signal)
      .then((blob) => {
        if (!activo) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch((fallo) => {
        if (activo && fallo?.name !== 'AbortError') setError(true)
      })

    return () => {
      activo = false
      controlador.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [idSolicitud, idEvidencia, cargarArchivo])

  return (
    <div className={`evidence-preview ${className}`}>
      {url ? (
        <img alt={`Evidencia ${nombreVisible}`} loading="lazy" src={url} />
      ) : error ? (
        <span className="evidence-preview-error">
          <Icon name="alert" size={20} /> No se pudo cargar
        </span>
      ) : (
        <span className="spinner" />
      )}
      <span className="evidence-preview-label" title={nombreVisible}>
        {nombreVisible}
      </span>
    </div>
  )
}
