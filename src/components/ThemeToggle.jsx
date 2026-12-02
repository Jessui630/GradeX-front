import { useEffect, useState } from 'react'
import { aplicarTema, temaInicial } from '../features/theme/theme'
import { Icon } from './Icon'

export function ThemeToggle({ compact = false }) {
  const [tema, setTema] = useState(() => temaInicial())

  useEffect(() => {
    aplicarTema(tema)
  }, [tema])

  useEffect(() => {
    if (window.localStorage.getItem('gradex-theme')) return undefined
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    function cambiar(evento) {
      setTema(evento.matches ? 'dark' : 'light')
    }
    media.addEventListener?.('change', cambiar)
    return () => media.removeEventListener?.('change', cambiar)
  }, [])

  const oscuro = tema === 'dark'
  return (
    <button
      aria-label={oscuro ? 'Activar modo claro' : 'Activar modo oscuro'}
      aria-pressed={oscuro}
      className={`icon-button theme-toggle${compact ? ' theme-toggle-compact' : ''}`}
      onClick={() => setTema(oscuro ? 'light' : 'dark')}
      title={oscuro ? 'Modo claro' : 'Modo oscuro'}
      type="button"
    >
      <Icon name={oscuro ? 'sun' : 'moon'} size={18} />
    </button>
  )
}
