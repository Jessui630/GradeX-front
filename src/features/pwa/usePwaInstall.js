import { useEffect, useState } from 'react'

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

export function usePwaInstall() {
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
