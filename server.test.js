// @vitest-environment node
import assert from 'node:assert/strict'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, request as httpRequest } from 'node:http'
import process from 'node:process'
import { mkdir, rename, rm, writeFile, access } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve('dist')
const backup = path.resolve('dist.__coverage_backup')
let hadDist = false
let server
let upstream
let baseUrl
let upstreamUrl
let upstreamRequests = []
let createGradeXServer
let securityHeaders

function listen(instance) {
  return new Promise((resolve, reject) => {
    instance.once('error', reject)
    instance.listen(0, '127.0.0.1', () => resolve(instance.address().port))
  })
}

function close(instance) {
  return new Promise((resolve) => {
    if (!instance?.listening) return resolve()
    instance.close(() => resolve())
  })
}

function rawRequest(targetPath) {
  return new Promise((resolve, reject) => {
    const request = httpRequest(
      {
        hostname: '127.0.0.1',
        port: new URL(baseUrl).port,
        path: targetPath,
        method: 'GET',
      },
      (response) => {
        let body = ''
        response.on('data', (chunk) => { body += chunk })
        response.on('end', () => resolve({
          status: response.statusCode,
          body,
        }))
      },
    )
    request.on('error', reject)
    request.end()
  })
}

async function existe(ruta) {
  try {
    await access(ruta)
    return true
  } catch {
    return false
  }
}

beforeAll(async () => {
  if (await existe(backup)) await rm(backup, { recursive: true, force: true })
  if (await existe(root)) {
    hadDist = true
    await rename(root, backup)
  }
  await mkdir(path.join(root, 'assets'), { recursive: true })
  await writeFile(
    path.join(root, 'index.html'),
    '<!doctype html><html><body><div id="root"></div><script src="/assets/app.js"></script><link rel="stylesheet" href="/assets/app.css"></body></html>',
  )
  await writeFile(path.join(root, 'assets', 'app.js'), 'console.log("gradex")')
  await writeFile(path.join(root, 'assets', 'app.css'), 'body{margin:0}')
  await writeFile(path.join(root, 'sw.js'), 'self.addEventListener("fetch", () => {})')
  await writeFile(path.join(root, 'manifest.webmanifest'), '{"name":"GradeX"}')

  upstream = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => { body += chunk })
    request.on('end', () => {
      upstreamRequests.push({
        method: request.method,
        url: request.url,
        headers: request.headers,
        body,
      })
      if (request.url === '/api/error') {
        response.writeHead(503, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify({ upstream: 'error' }))
        return
      }
      if (request.url === '/api/redirect') {
        response.writeHead(302, { Location: 'http://example.com/destino' })
        response.end()
        return
      }
      response.writeHead(200, { 'Content-Type': 'application/json', 'X-Upstream': 'yes' })
      response.end(JSON.stringify({
        method: request.method,
        url: request.url,
        body,
      }))
    })
  })
  const upstreamPort = await listen(upstream)
  upstreamUrl = `http://127.0.0.1:${upstreamPort}`
  process.env.BACKEND_ORIGIN = upstreamUrl
  ;({ createGradeXServer, securityHeaders } = await import('./server.mjs'))

  server = createGradeXServer()
  const port = await listen(server)
  baseUrl = `http://127.0.0.1:${port}`
})

afterAll(async () => {
  await close(server)
  await close(upstream)
  if (hadDist) {
    await rm(root, { recursive: true, force: true })
    await rename(backup, root)
  } else {
    await rm(root, { recursive: true, force: true })
  }
  delete process.env.BACKEND_ORIGIN
})

describe('servidor Node de producción', () => {
  it('expone cabeceras de seguridad y HSTS', () => {
    assert.equal(securityHeaders['X-Content-Type-Options'], 'nosniff')
    assert.equal(securityHeaders['X-Frame-Options'], 'DENY')
    assert.equal(securityHeaders['Referrer-Policy'], 'no-referrer')
    assert.equal(securityHeaders['X-Permitted-Cross-Domain-Policies'], 'none')
    assert.match(securityHeaders['Strict-Transport-Security'], /max-age=31536000/)
    assert.match(securityHeaders['Content-Security-Policy'], /frame-ancestors 'none'/)
  })

  it('sirve archivos estáticos, assets, HEAD y fallback SPA', async () => {
    const index = await fetch(`${baseUrl}/`)
    assert.equal(index.status, 200)
    assert.equal(index.headers.get('content-type'), 'text/html; charset=utf-8')
    assert.match(await index.text(), /id="root"/)
    assert.equal(index.headers.get('x-frame-options'), 'DENY')
    assert.equal(index.headers.get('strict-transport-security'), 'max-age=31536000')
    assert.match(index.headers.get('cache-control'), /no-cache/)

    const asset = await fetch(`${baseUrl}/assets/app.js`)
    assert.equal(asset.status, 200)
    assert.equal(asset.headers.get('content-type'), 'text/javascript; charset=utf-8')
    assert.match(asset.headers.get('cache-control'), /immutable/)

    const head = await fetch(`${baseUrl}/assets/app.css`, { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal(await head.text(), '')
    assert.ok(Number(head.headers.get('content-length')) > 0)

    const fallback = await fetch(`${baseUrl}/app/solicitudes/5`)
    assert.equal(fallback.status, 200)
    assert.match(await fallback.text(), /id="root"/)

    const manifest = await fetch(`${baseUrl}/manifest.webmanifest`)
    assert.equal(manifest.status, 200)
    assert.equal(manifest.headers.get('cache-control'), 'no-cache, no-store, must-revalidate')
  })

  it('rechaza métodos no permitidos, archivos inexistentes y rutas fuera del root', async () => {
    const post = await fetch(`${baseUrl}/`, { method: 'POST' })
    assert.equal(post.status, 405)
    assert.match(post.headers.get('allow'), /GET/)
    assert.equal(post.headers.get('x-content-type-options'), 'nosniff')

    const missing = await fetch(`${baseUrl}/no-existe.js`)
    assert.equal(missing.status, 404)
    assert.equal(missing.headers.get('x-frame-options'), 'DENY')

    const traversal = await fetch(`${baseUrl}/..%2Fpackage.json`)
    assert.equal(traversal.status, 404)

    const malformed = await fetch(`${baseUrl}/%E0%A4%A`)
    assert.equal(malformed.status, 404)
  })

  it('proxya /api al backend simulado con método, cuerpo y cabeceras', async () => {
    const get = await fetch(`${baseUrl}/api/echo?valor=1`)
    assert.equal(get.status, 200)
    assert.equal(get.headers.get('x-upstream'), 'yes')
    const getBody = await get.json()
    assert.equal(getBody.method, 'GET')
    assert.equal(getBody.url, '/api/echo?valor=1')
    assert.equal(upstreamRequests.at(-1).headers.host, new URL(upstreamUrl).host)
    assert.equal(upstreamRequests.at(-1).headers['x-forwarded-proto'], 'https')

    const post = await fetch(`${baseUrl}/api/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ producto: 'GradeX' }),
    })
    assert.equal(post.status, 200)
    const postBody = await post.json()
    assert.equal(postBody.method, 'POST')
    assert.equal(postBody.body, JSON.stringify({ producto: 'GradeX' }))
  })

  it('no sigue redirecciones del backend ni cambia el destino', async () => {
    const response = await fetch(`${baseUrl}/api/redirect`, { redirect: 'manual' })
    assert.equal(response.status, 302)
    assert.equal(response.headers.get('location'), 'http://example.com/destino')
  })

  it('rechaza rutas que intentan cambiar el origen o salir del prefijo API', async () => {
    const before = upstreamRequests.length
    const traversal = await rawRequest('/api/../package.json')
    assert.equal(traversal.status, 400)
    const encodedTraversal = await rawRequest('/api/%2e%2e/package.json')
    assert.equal(encodedTraversal.status, 400)

    const absolute = await rawRequest('http://example.com/api/echo')
    const protocolRelative = await rawRequest('//example.com/api/echo')
    assert.equal(absolute.status, 400)
    assert.equal(protocolRelative.status, 400)
    assert.equal(upstreamRequests.length, before)
  })

  it('acepta BACKEND_ORIGIN loopback con barras finales', async () => {
    const original = process.env.BACKEND_ORIGIN
    process.env.BACKEND_ORIGIN = `${upstreamUrl}///`
    try {
      const { createGradeXServer: createWithSlashes } = await import(
        `${pathToFileURL(path.resolve('server.mjs')).href}?slashes=${Date.now()}`
      )
      const instance = createWithSlashes()
      const port = await listen(instance)
      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/echo`)
        assert.equal(response.status, 200)
        assert.equal((await response.json()).url, '/api/echo')
      } finally {
        await close(instance)
      }
    } finally {
      process.env.BACKEND_ORIGIN = original
    }
  })

  it('rechaza BACKEND_ORIGIN HTTP fuera de loopback', async () => {
    const original = process.env.BACKEND_ORIGIN
    process.env.BACKEND_ORIGIN = 'http://example.com'
    try {
      await expect(
        import(
          `${pathToFileURL(path.resolve('server.mjs')).href}?inseguro=${Date.now()}`
        ),
      ).rejects.toThrow(/https fuera de localhost\/loopback/)
    } finally {
      process.env.BACKEND_ORIGIN = original
    }
  })

  it('rechaza esquemas, credenciales y query no permitidos en BACKEND_ORIGIN', async () => {
    const original = process.env.BACKEND_ORIGIN
    const invalidOrigins = [
      'ftp://example.com',
      'https://usuario:clave@example.com',
      'https://example.com/api?destino=otro',
    ]
    try {
      for (const [index, origin] of invalidOrigins.entries()) {
        process.env.BACKEND_ORIGIN = origin
        await expect(
          import(
            `${pathToFileURL(path.resolve('server.mjs')).href}?invalido=${index}-${Date.now()}`
          ),
        ).rejects.toThrow()
      }
    } finally {
      process.env.BACKEND_ORIGIN = original
    }
  })

  it('propaga respuestas de error y devuelve 503 cuando el backend no está disponible', async () => {
    const upstreamError = await fetch(`${baseUrl}/api/error`)
    assert.equal(upstreamError.status, 503)
    assert.deepEqual(await upstreamError.json(), { upstream: 'error' })

    await close(upstream)
    const unavailable = await fetch(`${baseUrl}/api/echo`)
    assert.equal(unavailable.status, 503)
    assert.match((await unavailable.json()).detail, /No fue posible conectar/)
  })

  it('devuelve 500 si no puede servir el fallback SPA', async () => {
    await rm(path.join(root, 'index.html'))
    const response = await fetch(`${baseUrl}/app/sin-index`)
    assert.equal(response.status, 500)
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')

    await writeFile(
      path.join(root, 'index.html'),
      '<!doctype html><html><body><div id="root"></div></body></html>',
    )
  })
})
