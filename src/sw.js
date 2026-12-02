import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { NetworkFirst } from 'workbox-strategies'

clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// Las navegaciones intentan la red primero; el HTML cacheado solo cubre fallos
// de red. Las respuestas /api nunca se cachean para proteger datos privados.
const navegacion = new NavigationRoute(
  new NetworkFirst({
    cacheName: 'gradex-paginas',
    networkTimeoutSeconds: 5,
  }),
  {
    denylist: [/^\/api(?:\/|$)/],
  },
)
navegacion.setCatchHandler(async () =>
  (await matchPrecache('/offline.html')) || Response.error())
registerRoute(navegacion)

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})
