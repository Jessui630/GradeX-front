import { registerSW } from 'virtual:pwa-register'

let actualizar = null

export function registrarPwa() {
  window.addEventListener('gradex:pwa-apply', () => actualizar?.(true))
  actualizar = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.dispatchEvent(new CustomEvent('gradex:pwa-update'))
    },
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent('gradex:pwa-offline-ready'))
    },
  })
  return actualizar
}

export function actualizarPwa() {
  actualizar?.(true)
}
