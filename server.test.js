// @vitest-environment node
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, request as httpRequest } from 'node:http'
import net from 'node:net'
import process from 'node:process'
import { mkdir, rename, rm, writeFile, access } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve('dist')
const backup = path.resolve('dist.__coverage_backup')
let hadDist = false
let server
let upstream
let attacker
let baseUrl
let upstreamUrl
let attackerUrl
let upstreamRequests = []
let attackerRequests = []
let createGradeXServer
let securityHeaders
let buildApiRequestPath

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

function rawRequest(targetPath, options = {}) {
  return new Promise((resolve, reject) => {
    const request = httpRequest(
      {
        hostname: '127.0.0.1',
        port: new URL(baseUrl).port,
        path: targetPath,
        method: options.method ?? 'GET',
        headers: options.headers,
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
    request.end(options.body)
  })
}

function rawSocketRequest(payload) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(Number(new URL(baseUrl).port), '127.0.0.1', () => {
      socket.write(payload)
    })
    let response = ''
    socket.on('data', (chunk) => { response += chunk.toString('latin1') })
    socket.on('end', () => resolve(response))
    socket.on('error', reject)
    socket.setTimeout(3000, () => {
      socket.destroy()
      reject(new Error('timeout'))
    })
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
      if (request.url.startsWith('/api/response-headers')) {
        response.writeHead(200, {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-End-To-End': 'keep',
          Connection: 'X-Hop, x-Otro, keep-alive',
          'X-Hop': 'drop',
          'X-Otro': 'drop-2',
          'Keep-Alive': 'timeout=5',
          'Proxy-Authenticate': 'Basic realm="test"',
        })
        response.end('respuesta-dinamica')
        return
      }
      if (request.url.startsWith('/api/response-isolation')) {
        const drop = request.url.includes('drop=1')
        const headers = { 'Content-Type': 'text/plain; charset=utf-8' }
        if (drop) {
          headers.Connection = 'X-Hop'
          headers['X-Hop'] = 'drop'
        } else {
          headers['X-Hop'] = 'keep'
        }
        response.writeHead(200, headers)
        response.end(drop ? 'drop' : 'keep')
        return
      }
      if (request.url.startsWith('/api/response-cookies')) {
        response.writeHead(200, {
          'Content-Type': 'application/json',
          'Set-Cookie': [
            'sesion=uno; Path=/; HttpOnly',
            'csrf=dos; Path=/; Secure',
          ],
        })
        response.end(JSON.stringify({ cookies: 2 }))
        return
      }
      if (request.url.startsWith('/api/response-sensitive')) {
        response.writeHead(200, {
          Connection: 'Set-Cookie, Content-Type, Content-Length, X-Hop',
          'Set-Cookie': ['sensible=uno; Path=/'],
          'Content-Type': 'text/plain',
          'Content-Length': Buffer.byteLength('respuesta-sensible'),
          'X-Hop': 'drop',
          'X-End-To-End': 'keep',
        })
        response.end('respuesta-sensible')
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

  attacker = createServer((request, response) => {
    attackerRequests.push({
      method: request.method,
      url: request.url,
      headers: request.headers,
    })
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ attacker: true }))
  })
  const attackerPort = await listen(attacker)
  attackerUrl = `http://127.0.0.1:${attackerPort}`

  process.env.BACKEND_ORIGIN = upstreamUrl
  ;({ createGradeXServer, securityHeaders, buildApiRequestPath } = await import(
    './server.mjs'
  ))

  server = createGradeXServer()
  const port = await listen(server)
  baseUrl = `http://127.0.0.1:${port}`
})

afterAll(async () => {
  await close(server)
  await close(upstream)
  await close(attacker)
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

  it('reenvía método, cuerpo, query, credenciales y cabeceras legítimas al backend fijo', async () => {
    const before = upstreamRequests.length
    const idempotencyKey = '11111111-1111-4111-8111-111111111111'
    const response = await rawRequest('/api/echo?uno=1&dos=a%20b', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer sintetico',
        Cookie: 'sesion=abc; csrf=def',
        'X-CSRF-Token': 'csrf-sintetico',
        'Idempotency-Key': idempotencyKey,
        'X-Client-Trace': 'traza-sintetica',
      },
      body: JSON.stringify({ producto: 'GradeX' }),
    })

    expect(response.status).toBe(200)
    const body = JSON.parse(response.body)
    expect(body.method).toBe('POST')
    expect(body.url).toBe('/api/echo?uno=1&dos=a%20b')
    expect(body.body).toBe(JSON.stringify({ producto: 'GradeX' }))

    const received = upstreamRequests.at(-1)
    expect(upstreamRequests.length).toBe(before + 1)
    expect(received.headers.host).toBe(new URL(upstreamUrl).host)
    expect(received.headers.authorization).toBe('Bearer sintetico')
    expect(received.headers.cookie).toBe('sesion=abc; csrf=def')
    expect(received.headers['x-csrf-token']).toBe('csrf-sintetico')
    expect(received.headers['idempotency-key']).toBe(idempotencyKey)
    expect(received.headers['x-client-trace']).toBe('traza-sintetica')
  })

  it('no permite que cabeceras del cliente cambien host, protocolo ni ruta', async () => {
    const beforeUpstream = upstreamRequests.length
    const beforeAttacker = attackerRequests.length
    const hostAtacante = `127.0.0.1:${new URL(attackerUrl).port}`
    const response = await rawRequest('/api/echo?origen=cliente', {
      headers: {
        Host: hostAtacante,
        'X-Forwarded-Host': 'attacker.example',
        'X-Forwarded-Proto': 'http',
        'X-Forwarded-Port': '80',
        'X-Forwarded-For': '6.6.6.6',
        Forwarded: 'host=attacker.example;proto=http',
        'X-Original-URL': '/administracion',
        'X-Rewrite-URL': '/administracion',
        'X-HTTP-Method-Override': 'DELETE',
        'X-Real-IP': '6.6.6.6',
        Authorization: 'Bearer solo-backend',
        Cookie: 'sesion=abc',
      },
    })

    expect(response.status).toBe(200)
    const body = JSON.parse(response.body)
    expect(body.method).toBe('GET')
    expect(body.url).toBe('/api/echo?origen=cliente')

    const received = upstreamRequests.at(-1)
    expect(upstreamRequests.length).toBe(beforeUpstream + 1)
    expect(received.headers.host).toBe(new URL(upstreamUrl).host)
    expect(received.headers['x-forwarded-proto']).toBe('https')
    expect(received.headers['x-forwarded-for']).toMatch(/127\.0\.0\.1/)
    expect(received.headers['x-forwarded-host']).toBeUndefined()
    expect(received.headers.forwarded).toBeUndefined()
    expect(received.headers['x-original-url']).toBeUndefined()
    expect(received.headers['x-rewrite-url']).toBeUndefined()
    expect(received.headers['x-http-method-override']).toBeUndefined()
    expect(received.headers['x-real-ip']).toBeUndefined()
    expect(attackerRequests.length).toBe(beforeAttacker)
  })

  it('rechaza rutas API ambiguas sin contactar al backend', async () => {
    const beforeUpstream = upstreamRequests.length
    const beforeAttacker = attackerRequests.length
    const invalidas = [
      '/api/%2f..%2fadministracion',
      '/api/%5c..%5cadministracion',
      '/api/%00',
      '/api/..%2fpackage.json',
      '/api/%2e%2e/package.json',
      '/api/echo%0d%0aHost:%20attacker.example',
      '/api/echo#fragmento',
      `/api/${String.fromCharCode(92)}..${String.fromCharCode(92)}package.json`,
    ]

    for (const target of invalidas) {
      const response = await rawRequest(target)
      expect(response.status, target).toBe(400)
    }

    expect(upstreamRequests.length).toBe(beforeUpstream)
    expect(attackerRequests.length).toBe(beforeAttacker)
  })

  it('no contacta destinos alternativos aunque la solicitud incluya credenciales', async () => {
    const beforeUpstream = upstreamRequests.length
    const beforeAttacker = attackerRequests.length
    const attackerPort = new URL(attackerUrl).port
    const destinos = [
      `http://127.0.0.1:${attackerPort}/api/echo`,
      `//127.0.0.1:${attackerPort}/api/echo`,
      `http://localhost:${attackerPort}/api/echo`,
    ]

    for (const target of destinos) {
      const response = await rawRequest(target, {
        headers: {
          Authorization: 'Bearer sintetico',
          Cookie: 'sesion=abc',
        },
      })
      expect(response.status, target).toBe(400)
    }

    expect(attackerRequests.length).toBe(beforeAttacker)
    expect(upstreamRequests.length).toBe(beforeUpstream)
  })

  it('normaliza solo rutas API y conserva la query string', () => {
    expect(buildApiRequestPath('/api')).toBe('/api')
    expect(buildApiRequestPath('/api/')).toBe('/api/')
    expect(buildApiRequestPath('/api/echo?uno=1&dos=a%20b')).toBe(
      '/api/echo?uno=1&dos=a%20b',
    )
    expect(buildApiRequestPath('/api/echo?q=Jos%C3%A9%20P%C3%A9rez')).toBe(
      '/api/echo?q=Jos%C3%A9%20P%C3%A9rez',
    )
    expect(buildApiRequestPath('/api/echo?q=C%3A%5Ctemp')).toBe(
      '/api/echo?q=C%3A%5Ctemp',
    )
    expect(
      buildApiRequestPath(
        '/api/echo?estado=PENDIENTE_ASIGNACION&pagina=1&tamanoPagina=20',
      ),
    ).toBe('/api/echo?estado=PENDIENTE_ASIGNACION&pagina=1&tamanoPagina=20')
    expect(buildApiRequestPath('/api/echo?a=1&a=2&vacio=&flag')).toBe(
      '/api/echo?a=1&a=2&vacio=&flag',
    )
    expect(buildApiRequestPath('/api/echo?q=%26%3D%3F')).toBe(
      '/api/echo?q=%26%3D%3F',
    )
    expect(
      buildApiRequestPath(
        `/api/echo?q=C:${String.fromCharCode(92)}temp`,
      ),
    ).toBeNull()
    expect(buildApiRequestPath('/api/../package.json')).toBeNull()
    expect(buildApiRequestPath('/api/%2e%2e/package.json')).toBeNull()
    expect(buildApiRequestPath('/api/%2fadministracion')).toBeNull()
    expect(buildApiRequestPath('/api/%5cadministracion')).toBeNull()
    expect(buildApiRequestPath('/api/echo#fragmento')).toBeNull()
    expect(buildApiRequestPath('http://example.com/api/echo')).toBeNull()
    expect(buildApiRequestPath('//example.com/api/echo')).toBeNull()
    expect(
      buildApiRequestPath(
        `/api/${String.fromCharCode(92)}..${String.fromCharCode(92)}package.json`,
      ),
    ).toBeNull()
    expect(buildApiRequestPath(`/api/${String.fromCharCode(0)}`)).toBeNull()
    expect(buildApiRequestPath()).toBeNull()
  })

  it('no sigue redirecciones del backend ni cambia el destino', async () => {
    const beforeUpstream = upstreamRequests.length
    const beforeAttacker = attackerRequests.length
    const response = await fetch(`${baseUrl}/api/redirect`, { redirect: 'manual' })
    assert.equal(response.status, 302)
    assert.equal(response.headers.get('location'), 'http://example.com/destino')
    expect(upstreamRequests.length).toBe(beforeUpstream + 1)
    expect(upstreamRequests.at(-1).url).toBe('/api/redirect')
    expect(attackerRequests.length).toBe(beforeAttacker)
  })

  it('elimina encabezados nombrados dinámicamente en Connection', async () => {
    const before = upstreamRequests.length
    const response = await rawRequest('/api/echo?dinamico=1', {
      method: 'POST',
      headers: {
        Connection: 'X-Hop,  x-Otro , keep-alive',
        'X-Hop': 'drop',
        'X-Otro': 'drop-2',
        'X-Keep': 'keep',
        'Content-Type': 'text/plain',
      },
      body: 'cuerpo-dinamico',
    })

    expect(response.status).toBe(200)
    const received = upstreamRequests.at(-1)
    expect(upstreamRequests.length).toBe(before + 1)
    expect(received.headers['x-hop']).toBeUndefined()
    expect(received.headers['x-otro']).toBeUndefined()
    expect(received.headers['x-keep']).toBe('keep')
    expect((received.headers.connection ?? '').toLowerCase()).not.toContain('x-hop')
    expect(received.body).toBe('cuerpo-dinamico')
  })

  it('interpreta Connection repetido y elimina todos sus campos', async () => {
    const before = upstreamRequests.length
    const raw = await rawSocketRequest(
      'POST /api/echo?repetido=1 HTTP/1.1\r\n' +
        'Host: frontend.local\r\n' +
        'Connection: X-Uno\r\n' +
        'Connection: x-Dos, close\r\n' +
        'X-Uno: drop-1\r\n' +
        'X-Dos: drop-2\r\n' +
        'X-Keep: keep\r\n' +
        'Content-Length: 0\r\n\r\n',
    )

    expect(raw.startsWith('HTTP/1.1 200')).toBe(true)
    const received = upstreamRequests.at(-1)
    expect(upstreamRequests.length).toBe(before + 1)
    expect(received.headers['x-uno']).toBeUndefined()
    expect(received.headers['x-dos']).toBeUndefined()
    expect(received.headers['x-keep']).toBe('keep')
  })

  it('rechaza Connection con tokens inválidos sin contactar al backend', async () => {
    const before = upstreamRequests.length
    const raw = await rawSocketRequest(
      'GET /api/echo?connection-invalida=1 HTTP/1.1\r\n' +
        'Host: frontend.local\r\n' +
        'Connection: x-hop, bad token\r\n' +
        'X-Hop: drop\r\n' +
        'Connection: close\r\n\r\n',
    )

    expect(raw.startsWith('HTTP/1.1 400')).toBe(true)
    expect(upstreamRequests.length).toBe(before)
  })

  it('conserva encabezados end-to-end cuando Connection no declara campos', async () => {
    const before = upstreamRequests.length
    const response = await rawRequest('/api/echo?sin-dinamico=1', {
      headers: {
        Connection: ' , close',
        'X-Keep': 'keep',
      },
    })

    expect(response.status).toBe(200)
    const received = upstreamRequests.at(-1)
    expect(upstreamRequests.length).toBe(before + 1)
    expect(received.headers['x-keep']).toBe('keep')
  })

  it('acepta solicitudes sin Connection y conserva campos end-to-end', async () => {
    const before = upstreamRequests.length
    const raw = await rawSocketRequest(
      'GET /api/echo?sin-connection=1 HTTP/1.0\r\n' +
        'Host: frontend.local\r\n' +
        'X-Keep: keep\r\n\r\n',
    )

    expect(raw.startsWith('HTTP/1.1 200')).toBe(true)
    const received = upstreamRequests.at(-1)
    expect(upstreamRequests.length).toBe(before + 1)
    expect(received.headers['x-keep']).toBe('keep')
  })

  it('elimina los encabezados hop-by-hop estáticos de la solicitud', async () => {
    const before = upstreamRequests.length
    const raw = await rawSocketRequest(
      'GET /api/echo?estaticos=1 HTTP/1.1\r\n' +
        'Host: frontend.local\r\n' +
        'Connection: close\r\n' +
        'Keep-Alive: timeout=5\r\n' +
        'TE: trailers\r\n' +
        'Trailer: X-Trailer\r\n' +
        'Proxy-Authorization: Basic sintetico\r\n' +
        'X-Keep: keep\r\n\r\n',
    )

    expect(raw.startsWith('HTTP/1.1 200')).toBe(true)
    const received = upstreamRequests.at(-1)
    expect(upstreamRequests.length).toBe(before + 1)
    expect(received.headers['keep-alive']).toBeUndefined()
    expect(received.headers.te).toBeUndefined()
    expect(received.headers.trailer).toBeUndefined()
    expect(received.headers['proxy-authorization']).toBeUndefined()
    expect(received.headers['x-keep']).toBe('keep')
  })

  it('aísla el filtro dinámico entre solicitudes consecutivas y concurrentes', async () => {
    const before = upstreamRequests.length
    await rawRequest('/api/echo?aislado=1', {
      headers: { Connection: 'x-hop', 'X-Hop': 'drop' },
    })
    await rawRequest('/api/echo?aislado=2', {
      headers: { 'X-Hop': 'keep' },
    })
    const [primera, segunda] = await Promise.all([
      rawRequest('/api/echo?concurrente=a', {
        headers: { Connection: 'x-hop', 'X-Hop': 'drop-a' },
      }),
      rawRequest('/api/echo?concurrente=b', {
        headers: { 'X-Hop': 'keep-b' },
      }),
    ])
    expect(primera.status).toBe(200)
    expect(segunda.status).toBe(200)

    const logs = upstreamRequests.slice(before)
    const porUrl = Object.fromEntries(logs.map((entry) => [entry.url, entry]))
    expect(porUrl['/api/echo?aislado=1'].headers['x-hop']).toBeUndefined()
    expect(porUrl['/api/echo?aislado=2'].headers['x-hop']).toBe('keep')
    expect(porUrl['/api/echo?concurrente=a'].headers['x-hop']).toBeUndefined()
    expect(porUrl['/api/echo?concurrente=b'].headers['x-hop']).toBe('keep-b')
  })

  it('no reenvía campos críticos declarados hop-by-hop', async () => {
    const before = upstreamRequests.length
    const body = JSON.stringify({ dato: 'sensible' })
    const response = await rawRequest('/api/echo?sensibles=1', {
      method: 'POST',
      headers: {
        Connection:
          'authorization, cookie, x-csrf-token, idempotency-key, content-type, content-length, host, set-cookie',
        Authorization: 'Bearer sintetico',
        Cookie: 'sesion=abc',
        'X-CSRF-Token': 'csrf-sintetico',
        'Idempotency-Key': '33333333-3333-4333-8333-333333333333',
        'Content-Type': 'application/json',
        'Content-Length': String(Buffer.byteLength(body)),
        'Set-Cookie': 'maliciosa=1',
        Host: 'evil.example',
      },
      body,
    })

    expect(response.status).toBe(200)
    const received = upstreamRequests.at(-1)
    expect(upstreamRequests.length).toBe(before + 1)
    expect(received.headers.authorization).toBeUndefined()
    expect(received.headers.cookie).toBeUndefined()
    expect(received.headers['x-csrf-token']).toBeUndefined()
    expect(received.headers['idempotency-key']).toBeUndefined()
    expect(received.headers['content-type']).toBeUndefined()
    expect(received.headers['content-length']).toBeUndefined()
    expect(received.headers['set-cookie']).toBeUndefined()
    expect(received.headers.host).toBe(new URL(upstreamUrl).host)
    expect(received.body).toBe(body)
    expect(received.headers['transfer-encoding']).toBe('chunked')
  })

  it('rechaza framing ambiguo y preserva Transfer-Encoding chunked legítimo', async () => {
    const before = upstreamRequests.length
    const ambiguo = await rawSocketRequest(
      'POST /api/echo?framing=ambiguo HTTP/1.1\r\n' +
        'Host: frontend.local\r\n' +
        'Content-Length: 4\r\n' +
        'Transfer-Encoding: chunked\r\n' +
        'Connection: close\r\n\r\n' +
        '0\r\n\r\n',
    )
    expect(ambiguo.startsWith('HTTP/1.1 400')).toBe(true)
    expect(upstreamRequests.length).toBe(before)

    const chunked = await rawSocketRequest(
      'POST /api/echo?framing=chunked HTTP/1.1\r\n' +
        'Host: frontend.local\r\n' +
        'Transfer-Encoding: chunked\r\n' +
        'Content-Type: text/plain\r\n' +
        'Connection: close\r\n\r\n' +
        '4\r\nhola\r\n0\r\n\r\n',
    )
    expect(chunked.startsWith('HTTP/1.1 200')).toBe(true)
    const received = upstreamRequests.at(-1)
    expect(received.url).toBe('/api/echo?framing=chunked')
    expect(received.body).toBe('hola')
  })

  it('preserva multipart, CSRF, idempotencia y cookies legítimas', async () => {
    const before = upstreamRequests.length
    const boundary = '----GradeXTestBoundary'
    const body = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="archivo"; filename="evidencia.png"',
      'Content-Type: image/png',
      '',
      'contenido-sintetico',
      `--${boundary}--`,
      '',
    ].join('\r\n')
    const idempotencyKey = '44444444-4444-4444-8444-444444444444'
    const response = await rawRequest('/api/solicitudes/1/evidencias', {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': String(Buffer.byteLength(body)),
        'X-CSRF-Token': 'csrf-sintetico',
        'Idempotency-Key': idempotencyKey,
        Cookie: 'sesion=abc',
      },
      body,
    })

    expect(response.status).toBe(200)
    const received = upstreamRequests.at(-1)
    expect(upstreamRequests.length).toBe(before + 1)
    expect(received.headers['content-type']).toBe(
      `multipart/form-data; boundary=${boundary}`,
    )
    expect(received.headers['content-length']).toBe(String(Buffer.byteLength(body)))
    expect(received.headers['x-csrf-token']).toBe('csrf-sintetico')
    expect(received.headers['idempotency-key']).toBe(idempotencyKey)
    expect(received.headers.cookie).toBe('sesion=abc')
    expect(received.body).toBe(body)
  })

  it('elimina encabezados dinámicos de la respuesta upstream', async () => {
    const response = await fetch(`${baseUrl}/api/response-headers`)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('respuesta-dinamica')
    expect(response.headers.get('x-hop')).toBeNull()
    expect(response.headers.get('x-otro')).toBeNull()
    expect(response.headers.get('proxy-authenticate')).toBeNull()
    expect(response.headers.get('x-end-to-end')).toBe('keep')
  })

  it('aísla el filtro dinámico entre respuestas', async () => {
    const primera = await fetch(`${baseUrl}/api/response-isolation?drop=1`)
    const segunda = await fetch(`${baseUrl}/api/response-isolation?drop=0`)
    expect(await primera.text()).toBe('drop')
    expect(primera.headers.get('x-hop')).toBeNull()
    expect(await segunda.text()).toBe('keep')
    expect(segunda.headers.get('x-hop')).toBe('keep')
  })

  it('preserva múltiples Set-Cookie legítimos', async () => {
    const response = await fetch(`${baseUrl}/api/response-cookies`)
    const cookies = response.headers.getSetCookie()
    expect(cookies).toHaveLength(2)
    expect(cookies[0]).toContain('sesion=uno')
    expect(cookies[1]).toContain('csrf=dos')
    expect(await response.json()).toEqual({ cookies: 2 })
  })

  it('elimina campos críticos declarados hop-by-hop por el upstream', async () => {
    const response = await fetch(`${baseUrl}/api/response-sensitive`)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('respuesta-sensible')
    expect(response.headers.get('set-cookie')).toBeNull()
    expect(response.headers.get('content-type')).toBeNull()
    expect(response.headers.get('content-length')).toBeNull()
    expect(response.headers.get('x-hop')).toBeNull()
    expect(response.headers.get('x-end-to-end')).toBe('keep')
  })

  it('conserva query strings legítimas codificadas', async () => {
    const url =
      '/api/echo?q=Jos%C3%A9%20P%C3%A9rez&q=C%3A%5Ctemp&estado=PENDIENTE_ASIGNACION&pagina=1&tamanoPagina=20&vacio='
    const response = await fetch(`${baseUrl}${url}`)
    expect(response.status).toBe(200)
    expect((await response.json()).url).toBe(url)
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
