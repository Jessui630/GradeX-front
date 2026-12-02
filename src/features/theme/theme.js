const CLAVE = 'gradex-theme'

export function temaInicial() {
  if (typeof window === 'undefined') return 'light'
  const guardado = window.localStorage.getItem(CLAVE)
  if (guardado === 'light' || guardado === 'dark') return guardado
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function aplicarTema(tema) {
  const valor = tema === 'dark' ? 'dark' : 'light'
  document.documentElement.dataset.theme = valor
  document.documentElement.style.colorScheme = valor
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', valor === 'dark' ? '#0f1424' : '#6336d8')
  try {
    window.localStorage.setItem(CLAVE, valor)
  } catch {
    // El tema sigue funcionando durante la sesión aunque el navegador bloquee el almacenamiento.
  }
  return valor
}
