import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiBlob, apiFetch, apiUpload } from './api'

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problemResponse(status, payload, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/problem+json', ...headers },
  })
}

describe('cliente HTTP', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('devuelve JSON y respeta 204', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiFetch('/catalogo/categorias')).resolves.toEqual({ ok: true })
    await expect(apiFetch('/perfil', { method: 'DELETE' })).resolves.toBeNull()
  })

  it('obtiene CSRF y lo envía en mutaciones', async () => {
    const fetchMock = vi.fn((url) => {
      if (String(url).endsWith('/sesiones/csrf'))
        return Promise.resolve(jsonResponse({ token: 'token-csrf' }))
      return Promise.resolve(jsonResponse({ guardado: true }))
    })
    vi.stubGlobal('fetch', fetchMock)

    await apiFetch('/perfil', { method: 'PUT', body: { nombre: 'Nuevo' }, csrf: true })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [, options] = fetchMock.mock.calls[1]
    expect(options.method).toBe('PUT')
    expect(options.headers['X-CSRF-Token']).toBe('token-csrf')
    expect(options.credentials).toBe('include')
    expect(options.body).toBe(JSON.stringify({ nombre: 'Nuevo' }))
  })

  it('traduce errores HTTP a ApiError con problem details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(problemResponse(409, {
      detail: 'La solicitud cambió de estado.',
      errors: { estado: ['Ya no es editable.'] },
    })))

    const error = await apiFetch('/solicitudes/1/enviar').catch((fallo) => fallo)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(409)
    expect(error.message).toBe('La solicitud cambió de estado.')
    expect(error.errors.estado[0]).toBe('Ya no es editable.')
  })

  it('traduce fallos de red a ApiError de estado 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('falló la red')))

    const error = await apiFetch('/catalogo/categorias').catch((fallo) => fallo)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
    expect(error.message).toContain('No fue posible conectar')
  })

  it('sube formularios con CSRF y devuelve la respuesta', async () => {
    const fetchMock = vi.fn((url) => {
      if (String(url).endsWith('/sesiones/csrf'))
        return Promise.resolve(jsonResponse({ token: 'token-csrf' }))
      return Promise.resolve(jsonResponse({ idEvidencia: 1 }, 201))
    })
    vi.stubGlobal('fetch', fetchMock)
    const datos = new FormData()
    datos.append('Archivo', new Blob(['x']), 'foto.png')

    const resultado = await apiUpload('/solicitudes/1/evidencias', datos)

    expect(resultado.idEvidencia).toBe(1)
    const [, options] = fetchMock.mock.calls[1]
    expect(options.body).toBe(datos)
    expect(options.headers['X-CSRF-Token']).toBe('token-csrf')
  })

  it('descarga blobs y propaga errores de archivo', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('imagen', {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      }))
      .mockResolvedValueOnce(problemResponse(404, { detail: 'Archivo no encontrado.' }))
    vi.stubGlobal('fetch', fetchMock)

    const blob = await apiBlob('/solicitudes/1/evidencias/2/archivo')
    expect(await blob.text()).toBe('imagen')

    const error = await apiBlob('/solicitudes/1/evidencias/3/archivo')
      .catch((fallo) => fallo)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(404)
  })

  it('traduce los estados HTTP sin cuerpo a mensajes seguros', async () => {
    const casos = [
      [401, 'El correo o la contraseña no son correctos.'],
      [403, 'No tienes permisos para realizar esta operación.'],
      [409, 'El correo ya está registrado.'],
      [429, 'Demasiadas solicitudes. Espera un momento antes de intentarlo de nuevo.'],
      [503, 'El servicio no está disponible en este momento. Intenta nuevamente.'],
      [500, 'Ocurrió un error inesperado. Intenta nuevamente.'],
      [418, 'No fue posible completar la operación.'],
    ]

    for (const [status, mensaje] of casos) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status })))
      const error = await apiFetch('/recurso').catch((fallo) => fallo)
      expect(error).toBeInstanceOf(ApiError)
      expect(error.status).toBe(status)
      expect(error.message).toBe(mensaje)
    }
  })

  it('conserva Retry-After y los detalles problem+json', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(problemResponse(429, {
      detail: 'Demasiadas solicitudes.',
      errors: { correo: ['Espera un momento.'] },
    }, { 'Retry-After': '12' })))
    const error = await apiFetch('/recurso').catch((fallo) => fallo)
    expect(error.status).toBe(429)
    expect(error.retryAfter).toBe('12')
    expect(error.errors.correo).toEqual(['Espera un momento.'])
  })

  it('detecta fallos al preparar CSRF y respuestas no JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(problemResponse(403, {
      detail: 'CSRF rechazado',
    })))
    const csrf = await apiFetch('/perfil', { method: 'PUT', csrf: true })
      .catch((fallo) => fallo)
    expect(csrf).toBeInstanceOf(ApiError)
    expect(csrf.status).toBe(403)
    expect(csrf.message).toContain('No fue posible preparar una solicitud segura')

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('red caída')))
    const red = await apiFetch('/perfil', { method: 'PUT', csrf: true }).catch((fallo) => fallo)
    expect(red.status).toBe(0)

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('texto plano', {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    })))
    await expect(apiFetch('/texto')).resolves.toEqual({ detail: 'texto plano' })

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{invalido', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })))
    await expect(apiFetch('/json-invalido')).resolves.toBeNull()
  })

  it('propaga errores de formularios, blobs y abortos sin convertirlos en red', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ token: 'csrf' }))
      .mockResolvedValueOnce(problemResponse(400, { detail: 'Archivo inválido' }))
      .mockResolvedValueOnce(problemResponse(404, { detail: 'No existe' }))
      .mockRejectedValueOnce(Object.assign(new Error('abortado'), { name: 'AbortError' }))
    vi.stubGlobal('fetch', fetchMock)

    const datos = new FormData()
    datos.append('Archivo', new Blob(['x']), 'foto.png')
    const errorSubida = await apiUpload('/solicitudes/1/evidencias', datos)
      .catch((fallo) => fallo)
    expect(errorSubida.status).toBe(400)
    expect(errorSubida.message).toBe('Archivo inválido')

    const errorBlob = await apiBlob('/solicitudes/1/evidencias/2/archivo')
      .catch((fallo) => fallo)
    expect(errorBlob.status).toBe(404)

    const abortado = await apiBlob('/solicitudes/1/evidencias/3/archivo')
      .catch((fallo) => fallo)
    expect(abortado.name).toBe('AbortError')
    expect(abortado).not.toBeInstanceOf(ApiError)
  })
})
