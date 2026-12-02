import { useEffect, useState } from 'react'
import { Icon } from './Icon'

export function PwaUpdateBanner() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    function mostrar() {
      setVisible(true)
    }
    window.addEventListener('gradex:pwa-update', mostrar)
    return () => window.removeEventListener('gradex:pwa-update', mostrar)
  }, [])

  if (!visible) return null

  return (
    <div className="pwa-banner" role="status">
      <Icon name="download" size={18} />
      <span>Hay una nueva versión de GradeX disponible.</span>
      <button className="button button-primary button-small" onClick={() => window.dispatchEvent(new Event('gradex:pwa-apply'))} type="button">
        Actualizar
      </button>
      <button aria-label="Posponer actualización" className="icon-button" onClick={() => setVisible(false)} type="button">
        <Icon name="close" size={16} />
      </button>
    </div>
  )
}

export function OfflineBanner() {
  const [sinConexion, setSinConexion] = useState(() => !navigator.onLine)

  useEffect(() => {
    function online() {
      setSinConexion(false)
    }
    function offline() {
      setSinConexion(true)
    }
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [])

  if (!sinConexion) return null
  return (
    <div className="offline-banner" role="status">
      <Icon name="wifi-off" size={18} />
      <span>Sin conexión. Algunas funciones no están disponibles hasta recuperar Internet.</span>
      <a className="button button-secondary button-small" href="/offline">Más información</a>
    </div>
  )
}
