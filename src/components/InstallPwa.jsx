import { useEffect, useState } from 'react'
import { Icon } from './Icon'

let promptDiferido = null
const oyentes = new Set()

function notificar() {
  oyentes.forEach((oyente) => oyente())
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (evento) => {
    evento.preventDefault()
    promptDiferido = evento
    notificar()
  })
  window.addEventListener('appinstalled', () => {
    promptDiferido = null
    notificar()
  })
}

function modoInstalado() {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
}

function usePwaInstall() {
  const [puedeInstalar, setPuedeInstalar] = useState(Boolean(promptDiferido))
  const [instalada, setInstalada] = useState(modoInstalado)
  const [esIOS] = useState(() => typeof window !== 'undefined' &&
    /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()))
  const [esSafari] = useState(() => typeof window !== 'undefined' &&
    /safari/.test(window.navigator.userAgent.toLowerCase()) &&
    !/chrome|crios|fxios/.test(window.navigator.userAgent.toLowerCase()))

  useEffect(() => {
    function actualizar() {
      setPuedeInstalar(Boolean(promptDiferido))
      setInstalada(modoInstalado())
    }
    oyentes.add(actualizar)
    return () => oyentes.delete(actualizar)
  }, [])

  async function instalar() {
    if (!promptDiferido) return false
    promptDiferido.prompt()
    const eleccion = await promptDiferido.userChoice
    promptDiferido = null
    notificar()
    return eleccion.outcome === 'accepted'
  }

  return { puedeInstalar, instalada, esIOS, esSafari, instalar }
}

export function InstallPwaButton({ compact = false }) {
  const { puedeInstalar, instalada, esIOS, esSafari, instalar } = usePwaInstall()
  const [abierto, setAbierto] = useState(false)
  const [mensaje, setMensaje] = useState('')

  if (instalada) return null

  async function accion() {
    if (puedeInstalar) {
      const aceptada = await instalar()
      setMensaje(aceptada ? 'GradeX se está instalando.' : 'Puedes instalarla más tarde desde el menú del navegador.')
      return
    }
    setAbierto(true)
  }

  const instrucciones = esIOS
    ? [
        'Abre esta página en Safari.',
        'Pulsa el botón Compartir.',
        'Elige “Añadir a pantalla de inicio”.',
        'Confirma el nombre GradeX.',
      ]
    : esSafari
      ? [
          'Abre el menú Compartir de Safari.',
          'Elige “Añadir al Dock” o “Añadir a pantalla de inicio”.',
          'Confirma la instalación.',
        ]
      : [
          'Abre el menú del navegador (tres puntos).',
          'Busca “Instalar aplicación” o “Instalar GradeX”.',
          'Confirma la instalación.',
          'Si no aparece, actualiza el navegador o usa Chrome/Edge.',
        ]

  return (
    <>
      <button
        className={`button button-secondary install-button${compact ? ' install-button-compact' : ''}`}
        onClick={accion}
        type="button"
      >
        <Icon name="download" size={17} />
        {compact ? 'Instalar' : 'Instalar GradeX'}
      </button>
      {mensaje ? <span className="sr-only" role="status">{mensaje}</span> : null}
      {abierto ? (
        <div
          aria-label="Instalar GradeX"
          aria-modal="true"
          className="modal-backdrop"
          onKeyDown={(evento) => {
            if (evento.key === 'Escape') setAbierto(false)
          }}
          role="dialog"
        >
          <div className="modal-card install-modal">
            <div className="panel-card-heading">
              <span className="feature-icon"><Icon name="download" size={22} /></span>
              <div>
                <p className="card-kicker">Aplicación web instalable</p>
                <h2>Instalar GradeX</h2>
              </div>
              <button aria-label="Cerrar" className="icon-button" onClick={() => setAbierto(false)} type="button">
                <Icon name="close" size={17} />
              </button>
            </div>
            <p>
              GradeX se instala directamente desde el navegador. No es una aplicación nativa
              ni requiere tienda de aplicaciones.
            </p>
            <ol className="install-steps">
              {instrucciones.map((instruccion) => <li key={instruccion}>{instruccion}</li>)}
            </ol>
            {!esIOS && !esSafari ? (
              <p className="field-hint">
                Si el navegador no ofrece la instalación, puedes seguir usando GradeX en la web.
              </p>
            ) : null}
            <button className="button button-primary button-block" onClick={() => setAbierto(false)} type="button">
              Entendido
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
