import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import {
  createServer,
  request as httpRequest,
  validateHeaderName,
} from 'node:http'
import { request as httpsRequest } from 'node:https'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'dist')
const DEFAULT_BACKEND_ORIGIN =
  'https://gradex-api-bxbrgzbvf8bxa6h8.westus-01.azurewebsites.net'
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])
const RUNTIME_ENVIRONMENTS = new Set(['development', 'test', 'production'])
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'proxy-connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
])
const PROXY_CONTROLLED_HEADERS = new Set([
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-port',
  'x-forwarded-prefix',
  'x-forwarded-proto',
  'x-http-method-override',
  'x-original-url',
  'x-real-ip',
  'x-rewrite-url',
])
const INVALID_API_PATH_ENCODING = /%(?:0[0-9a-f]|1[0-9a-f]|2f|5c|7f)/i

function trimTrailingSlashes(value) {
  let end = value.length
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1
  return value.slice(0, end)
}

function rawHeaderValues(message, headerName) {
  const values = []
  const { rawHeaders } = message
  for (let index = 0; index + 1 < rawHeaders.length; index += 2) {
    if (rawHeaders[index].toLowerCase() === headerName) {
      values.push(rawHeaders[index + 1])
    }
  }
  return values
}

function connectionOptions(message) {
  const tokens = new Set()
  let invalid = false
  for (const value of rawHeaderValues(message, 'connection')) {
    for (const part of String(value).split(',')) {
      const token = part.trim().toLowerCase()
      if (token.length === 0) continue
      try {
        validateHeaderName(token)
      } catch {
        invalid = true
        continue
      }
      tokens.add(token)
    }
  }
  return { tokens, invalid }
}

function withoutHopByHopHeaders(message, { rejectInvalid = false } = {}) {
  // El conjunto se crea por mensaje: una opción Connection de un cliente no
  // puede afectar a solicitudes ni respuestas posteriores.
  const { tokens, invalid } = connectionOptions(message)
  if (rejectInvalid && invalid) return null

  const excluded = new Set([...HOP_BY_HOP_HEADERS, ...tokens])
  const headers = Object.create(null)
  for (const [name, value] of Object.entries(message.headers)) {
    if (!excluded.has(name)) headers[name] = value
  }
  return headers
}

export function resolveRuntimeEnvironment(value = process.env.NODE_ENV) {
  return RUNTIME_ENVIRONMENTS.has(value) ? value : 'unknown'
}

function connectionHostname(hostname) {
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    return hostname.slice(1, -1)
  }
  return hostname
}

function isLoopbackHost(hostname) {
  return LOOPBACK_HOSTS.has(hostname.toLowerCase())
}

export function validateBackendOrigin(
  rawOrigin,
  environment = resolveRuntimeEnvironment(),
) {
  if (typeof rawOrigin !== 'string' || rawOrigin.length === 0) {
    throw new Error('BACKEND_ORIGIN no está definido o está vacío.')
  }

  const backendOrigin = trimTrailingSlashes(rawOrigin)
  let url
  try {
    url = new URL(backendOrigin)
  } catch {
    throw new Error(`BACKEND_ORIGIN no es una URL válida: ${backendOrigin}`)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`BACKEND_ORIGIN debe usar http o https: ${backendOrigin}`)
  }
  if (url.username || url.password) {
    throw new Error('BACKEND_ORIGIN no debe incluir credenciales embebidas.')
  }
  if (url.search || url.hash) {
    throw new Error('BACKEND_ORIGIN no debe incluir query string ni fragmento.')
  }

  const loopback = isLoopbackHost(url.hostname)
  if (url.protocol === 'http:') {
    if (!loopback) {
      throw new Error(
        'BACKEND_ORIGIN debe usar https fuera de localhost/loopback.',
      )
    }
    if (environment !== 'development' && environment !== 'test') {
      throw new Error(
        `BACKEND_ORIGIN no puede usar http en el entorno ${environment}; solo desarrollo y pruebas admiten loopback.`,
      )
    }
  }

  return { environment, loopback, url }
}

export function buildApiRequestPath(requestUrl) {
  // El backslash literal no forma parte del contrato legítimo; las formas
  // codificadas (%5C) de la query se conservan y se validan más abajo.
  if (
    typeof requestUrl !== 'string' ||
    !requestUrl.startsWith('/') ||
    requestUrl.startsWith('//') ||
    requestUrl.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(requestUrl)
  ) {
    return null
  }

  let target
  try {
    target = new URL(requestUrl, 'https://gradex.local')
  } catch {
    return null
  }

  if (target.origin !== 'https://gradex.local') return null
  if (target.username || target.password || target.hash) return null
  if (target.pathname !== '/api' && !target.pathname.startsWith('/api/')) {
    return null
  }
  if (INVALID_API_PATH_ENCODING.test(target.pathname)) return null

  return `${target.pathname}${target.search}`
}

const runtimeEnvironment = resolveRuntimeEnvironment()
const backend = validateBackendOrigin(
  process.env.BACKEND_ORIGIN ?? DEFAULT_BACKEND_ORIGIN,
  runtimeEnvironment,
)
const backendRequest =
  backend.url.protocol === 'https:' ? httpsRequest : httpRequest
const backendConnection = Object.freeze({
  protocol: backend.url.protocol,
  hostname: connectionHostname(backend.url.hostname),
  port: backend.url.port || undefined,
})
const backendHostHeader = backend.url.host

export const backendRuntimePolicy = Object.freeze({
  environment: backend.environment,
  protocol: backend.url.protocol,
  host: backend.url.host,
  loopback: backend.loopback,
})

const port = Number(process.env.PORT ?? 8080)

const mime = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
])

export const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    ...securityHeaders,
    'Content-Type': 'application/problem+json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  })
  response.end(body)
}

function proxy(request, response) {
  const requestPath = buildApiRequestPath(request.url)
  if (requestPath === null) {
    sendJson(response, 400, {
      title: 'Solicitud inválida',
      status: 400,
      detail: 'La ruta del API no es válida.',
    })
    return
  }

  const headers = withoutHopByHopHeaders(request, { rejectInvalid: true })
  if (headers === null) {
    sendJson(response, 400, {
      title: 'Solicitud inválida',
      status: 400,
      detail: 'La cabecera Connection no es válida.',
    })
    return
  }
  for (const name of PROXY_CONTROLLED_HEADERS) delete headers[name]

  headers.host = backendHostHeader
  // GradeX-back solo consume X-Forwarded-For y X-Forwarded-Proto. No se
  // regenera X-Forwarded-Host porque no tiene finalidad en el contrato.
  headers['x-forwarded-proto'] = 'https'
  headers['x-forwarded-for'] = request.socket.remoteAddress ?? ''

  const upstream = backendRequest(
    {
      ...backendConnection,
      method: request.method,
      path: requestPath,
      headers,
      timeout: 60_000,
    },
    (upstreamResponse) => {
      const responseHeaders = withoutHopByHopHeaders(upstreamResponse)
      response.writeHead(upstreamResponse.statusCode ?? 502, {
        ...responseHeaders,
        ...securityHeaders,
      })
      upstreamResponse.pipe(response)
    },
  )

  upstream.on('timeout', () => {
    upstream.destroy()
    if (!response.headersSent) {
      sendJson(response, 503, {
        title: 'Servicio no disponible',
        status: 503,
        detail: 'El API no respondió a tiempo.',
      })
    }
  })
  upstream.on('error', () => {
    if (!response.headersSent) {
      sendJson(response, 503, {
        title: 'Servicio no disponible',
        status: 503,
        detail: 'No fue posible conectar con el API.',
      })
    } else {
      response.destroy()
    }
  })
  request.pipe(upstream)
}

function safePath(urlPath) {
  let decoded
  try {
    decoded = decodeURIComponent(urlPath)
  } catch {
    return null
  }
  const resolved = path.resolve(root, `.${decoded}`)
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) return null
  return resolved
}

async function serveStatic(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { ...securityHeaders, Allow: 'GET, HEAD' })
    response.end()
    return
  }

  const url = new URL(request.url ?? '/', 'https://gradex.local')
  const candidate = safePath(url.pathname)
  if (candidate === null) {
    response.writeHead(404, securityHeaders)
    response.end()
    return
  }

  let file = candidate
  let fileStat
  try {
    fileStat = await stat(file)
    if (fileStat.isDirectory()) {
      file = path.join(file, 'index.html')
      fileStat = await stat(file)
    }
  } catch {
    fileStat = undefined
  }

  if (!fileStat) {
    if (path.extname(url.pathname)) {
      response.writeHead(404, securityHeaders)
      response.end()
      return
    }
    file = path.join(root, 'index.html')
    fileStat = await stat(file)
  }

  const extension = path.extname(file).toLowerCase()
  const basename = path.basename(file)
  const isIndex = basename === 'index.html'
  const isPwaEntry = basename === 'sw.js' || basename === 'registerSW.js'
  const isImmutable = url.pathname.startsWith('/assets/')
  const headers = {
    ...securityHeaders,
    'Content-Type': mime.get(extension) ?? 'application/octet-stream',
    'Content-Length': fileStat.size,
    'Cache-Control': isIndex || extension === '.webmanifest' || isPwaEntry
      ? 'no-cache, no-store, must-revalidate'
      : isImmutable
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600',
  }

  response.writeHead(200, headers)
  if (request.method === 'HEAD') {
    response.end()
    return
  }
  createReadStream(file).pipe(response)
}

export function createGradeXServer() {
  return createServer((request, response) => {
    const requestUrl = request.url ?? '/'
    if (!requestUrl.startsWith('/') || requestUrl.startsWith('//')) {
      sendJson(response, 400, {
        title: 'Solicitud inválida',
        status: 400,
        detail: 'El destino de la solicitud no es válido.',
      })
      return
    }

    const requestPath = requestUrl.split('?')[0]
    if (requestPath === '/api' || requestPath.startsWith('/api/')) {
      proxy(request, response)
      return
    }
    serveStatic(request, response).catch(() => {
      if (!response.headersSent) {
        response.writeHead(500, securityHeaders)
        response.end()
      }
    })
  })
}

const entryPoint = process.argv[1]
  ? pathToFileURL(process.argv[1]).href
  : ''
if (entryPoint === import.meta.url) {
  const server = createGradeXServer()
  server.listen(port, '0.0.0.0', () => {
    console.log(`GradeX frontend escuchando en ${port}`)
  })
}
