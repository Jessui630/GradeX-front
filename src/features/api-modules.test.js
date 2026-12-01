import { afterEach, describe, expect, it, vi } from 'vitest'
import * as authApi from './auth/auth.api'
import * as catalogApi from './catalog/catalog.api'
import * as certificadosApi from './certificados/certificados.api'
import * as perfilApi from './perfil/perfil.api'
import * as solicitudesApi from './solicitudes/solicitudes.api'
import * as especialistaApi from './especialista/especialista.api'
import * as notificacionesApi from './notificaciones/notificaciones.api'
import * as administracionApi from './administracion/administracion.api'
import { ApiError } from '../lib/ApiError'

function json(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

function prepararFetch(handler) {
  const calls = []
  const fetchMock = vi.fn(async (url, options = {}) => {
    const call = { url: String(url), options }
    calls.push(call)
    if (String(url).endsWith('/api/sesiones/csrf')) {
      return json({ token: 'csrf-de-prueba' })
    }
    return handler(call) ?? json({ ok: true })
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

function llamadasDeDatos(calls, desde) {
  return calls
    .slice(desde)
    .filter((call) => !call.url.endsWith('/api/sesiones/csrf'))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('servicios HTTP por dominio', () => {
  it('autenticación usa los métodos, cuerpos y CSRF correctos', async () => {
    const calls = prepararFetch(() => json({ idUsuario: 1 }))

    await authApi.registrarCuenta({ nombreCompleto: 'Cuenta', correo: 'a@example.com' })
    let datos = llamadasDeDatos(calls, 0)
    expect(datos).toHaveLength(1)
    expect(datos[0].url).toBe('/api/cuentas')
    expect(datos[0].options.method).toBe('POST')
    expect(JSON.parse(datos[0].options.body)).toEqual({
      nombreCompleto: 'Cuenta',
      correo: 'a@example.com',
    })

    const desde = calls.length
    await authApi.iniciarSesion({ correo: 'a@example.com', contrasena: 'x' })
    datos = llamadasDeDatos(calls, desde)
    expect(datos[0].url).toBe('/api/sesiones')
    expect(datos[0].options.method).toBe('POST')
    expect(datos[0].options.headers['X-CSRF-Token']).toBe('csrf-de-prueba')

    const desdeSesion = calls.length
    await authApi.obtenerSesionActual()
    datos = llamadasDeDatos(calls, desdeSesion)
    expect(datos[0].url).toBe('/api/sesiones/actual')
    expect(datos[0].options.method ?? 'GET').toBe('GET')

    const desdeCierre = calls.length
    await authApi.cerrarSesion()
    datos = llamadasDeDatos(calls, desdeCierre)
    expect(datos[0].url).toBe('/api/sesiones/actual')
    expect(datos[0].options.method).toBe('DELETE')
    expect(datos[0].options.headers['X-CSRF-Token']).toBe('csrf-de-prueba')
  })

  it('catálogo, certificados y perfil respetan rutas y codificación', async () => {
    const calls = prepararFetch(() => json({ ok: true }))

    await catalogApi.listarCategorias()
    await catalogApi.listarMarcas(7)
    await catalogApi.obtenerRequisitos(7)
    let datos = llamadasDeDatos(calls, 0)
    expect(datos.map((call) => call.url)).toEqual([
      '/api/catalogo/categorias',
      '/api/catalogo/categorias/7/marcas',
      '/api/catalogo/categorias/7/requisitos',
    ])

    const desdeCertificados = calls.length
    await certificadosApi.listarCertificados()
    await certificadosApi.obtenerCertificadoSolicitud(5)
    await certificadosApi.verificarCertificado('token con espacio')
    await certificadosApi.verificarCertificadoPorNumero('GX 100/2026')
    datos = llamadasDeDatos(calls, desdeCertificados)
    expect(datos.map((call) => call.url)).toEqual([
      '/api/certificados',
      '/api/certificados/solicitud/5',
      '/api/certificados/verificar/token con espacio',
      '/api/certificados/verificar/numero/GX%20100%2F2026',
    ])

    const desdePerfil = calls.length
    await perfilApi.obtenerPerfil()
    await perfilApi.actualizarPerfil({ nombreCompleto: 'Nuevo' })
    await perfilApi.cambiarContrasena({ actual: 'a', nueva: 'b' })
    datos = llamadasDeDatos(calls, desdePerfil)
    expect(datos.map((call) => [call.url, call.options.method ?? 'GET'])).toEqual([
      ['/api/perfil', 'GET'],
      ['/api/perfil', 'PUT'],
      ['/api/perfil/contrasena', 'PUT'],
    ])
    expect(datos[1].options.headers['X-CSRF-Token']).toBe('csrf-de-prueba')
    expect(JSON.parse(datos[2].options.body)).toEqual({ actual: 'a', nueva: 'b' })
  })

  it('solicitudes conserva idempotencia, filtros, formularios y blobs', async () => {
    const calls = prepararFetch((call) => {
      if (call.url.includes('/evidencias/9/archivo')) {
        return new Response('imagen', {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        })
      }
      return json({ idSolicitud: 5 })
    })

    await solicitudesApi.crearSolicitud({ nombre: 'Producto' }, 'clave-123')
    let datos = llamadasDeDatos(calls, 0)
    expect(datos[0].url).toBe('/api/solicitudes')
    expect(datos[0].options.headers['Idempotency-Key']).toBe('clave-123')
    expect(JSON.parse(datos[0].options.body)).toEqual({ nombre: 'Producto' })

    const desde = calls.length
    await solicitudesApi.enviarSolicitud(5)
    await solicitudesApi.listarSolicitudes({ pagina: 2, tamanoPagina: 5, estado: 'BORRADOR' })
    await solicitudesApi.obtenerSolicitud(5)
    datos = llamadasDeDatos(calls, desde)
    expect(datos[0].url).toBe('/api/solicitudes/5/enviar')
    expect(datos[0].options.method).toBe('POST')
    expect(datos[1].url).toBe('/api/solicitudes?pagina=2&tamanoPagina=5&estado=BORRADOR')
    expect(datos[2].url).toBe('/api/solicitudes/5')

    const desdeListado = calls.length
    await solicitudesApi.listarSolicitudes()
    datos = llamadasDeDatos(calls, desdeListado)
    expect(datos[0].url).toBe('/api/solicitudes?pagina=1&tamanoPagina=10')

    const formulario = new FormData()
    formulario.append('Archivo', new Blob(['x']), 'foto.png')
    const desdeSubida = calls.length
    await solicitudesApi.subirEvidencia(5, 3, formulario.get('Archivo'), 'Descripción')
    datos = llamadasDeDatos(calls, desdeSubida)
    expect(datos[0].url).toBe('/api/solicitudes/5/evidencias')
    expect(datos[0].options.body).toBeInstanceOf(FormData)
    expect(datos[0].options.body.get('IdTipoEvidencia')).toBe('3')
    expect(datos[0].options.body.get('Descripcion')).toBe('Descripción')
    expect(datos[0].options.headers['X-CSRF-Token']).toBe('csrf-de-prueba')

    const desdeArchivo = calls.length
    const archivo = await solicitudesApi.obtenerArchivoEvidencia(5, 9)
    expect(await archivo.text()).toBe('imagen')
    datos = llamadasDeDatos(calls, desdeArchivo)
    expect(datos[0].url).toBe('/api/solicitudes/5/evidencias/9/archivo')
    expect(datos[0].options.headers.Accept).toBe('image/*')
  })

  it('especialista y notificaciones respetan métodos y cuerpos', async () => {
    const calls = prepararFetch((call) => {
      if (call.url.includes('/archivo')) {
        return new Response('evidencia', { status: 200 })
      }
      return json({ ok: true })
    })

    await especialistaApi.listarAsignaciones({ pagina: 3, tamanoPagina: 4, estado: 'ASIGNADA' })
    await especialistaApi.obtenerAsignacion(8)
    await especialistaApi.guardarEvaluacion(8, { dictamen: 'AUTENTICO' })
    await especialistaApi.finalizarEvaluacion(8, { dictamen: 'AUTENTICO' })
    await especialistaApi.solicitarEvidencia(8, { descripcion: 'Falta etiqueta' })
    await especialistaApi.emitirCertificado(8)
    const datos = llamadasDeDatos(calls, 0)
    expect(datos.map((call) => [call.url, call.options.method ?? 'GET'])).toEqual([
      ['/api/especialista/asignaciones?pagina=3&tamanoPagina=4&estado=ASIGNADA', 'GET'],
      ['/api/especialista/asignaciones/8', 'GET'],
      ['/api/especialista/asignaciones/8/evaluacion', 'PUT'],
      ['/api/especialista/asignaciones/8/dictamen', 'POST'],
      ['/api/especialista/asignaciones/8/solicitar-evidencia', 'POST'],
      ['/api/especialista/asignaciones/8/certificado', 'POST'],
    ])
    expect(datos.every((call) => call.options.headers['X-CSRF-Token'] === 'csrf-de-prueba'))
      .toBe(false)
    expect(datos[1].options.headers['X-CSRF-Token']).toBeUndefined()
    expect(datos[2].options.headers['X-CSRF-Token']).toBe('csrf-de-prueba')

    const desdeArchivo = calls.length
    const archivo = await especialistaApi.obtenerArchivoEvidencia(8, 3)
    expect(await archivo.text()).toBe('evidencia')
    expect(llamadasDeDatos(calls, desdeArchivo)[0].url)
      .toBe('/api/especialista/asignaciones/8/evidencias/3/archivo')

    const desdeNotificaciones = calls.length
    await notificacionesApi.listarNotificaciones({
      pagina: 2,
      tamanoPagina: 10,
      soloNoLeidas: true,
    })
    await notificacionesApi.contarNoLeidas()
    await notificacionesApi.marcarLeida(4)
    await notificacionesApi.marcarTodasLeidas()
    const notificaciones = llamadasDeDatos(calls, desdeNotificaciones)
    expect(notificaciones.map((call) => [call.url, call.options.method ?? 'GET'])).toEqual([
      ['/api/notificaciones?pagina=2&tamanoPagina=10&soloNoLeidas=true', 'GET'],
      ['/api/notificaciones/no-leidas', 'GET'],
      ['/api/notificaciones/4/leida', 'PATCH'],
      ['/api/notificaciones/leer-todas', 'PATCH'],
    ])
    expect(notificaciones[2].options.headers['X-CSRF-Token']).toBe('csrf-de-prueba')
    expect(notificaciones[3].options.headers['X-CSRF-Token']).toBe('csrf-de-prueba')
  })

  it('propaga los errores de cada dominio como ApiError', async () => {
    prepararFetch(() => json({ detail: 'Fallo del servidor' }, 500))

    await expect(catalogApi.listarCategorias()).rejects.toBeInstanceOf(ApiError)
    await expect(certificadosApi.listarCertificados()).rejects.toBeInstanceOf(ApiError)
    await expect(perfilApi.obtenerPerfil()).rejects.toBeInstanceOf(ApiError)
    await expect(solicitudesApi.obtenerSolicitud(1)).rejects.toBeInstanceOf(ApiError)
    await expect(especialistaApi.obtenerAsignacion(1)).rejects.toBeInstanceOf(ApiError)
    await expect(notificacionesApi.contarNoLeidas()).rejects.toBeInstanceOf(ApiError)
    await expect(administracionApi.listarCategoriasAdmin()).rejects.toBeInstanceOf(ApiError)
  })
})

describe('administracion.api · contratos HTTP', () => {
  it('ejecuta todas las operaciones administrativas reales con su contrato', async () => {
    const calls = prepararFetch(() => json({ ok: true }))
    const casos = [
      ['listarSolicitudesAsignacion', () => administracionApi.listarSolicitudesAsignacion({
        pagina: 2,
        tamanoPagina: 5,
        estado: 'ASIGNADA',
      }), '/api/administracion/solicitudes?pagina=2&tamanoPagina=5&estado=ASIGNADA', 'GET'],
      ['listarSolicitudesAsignacion sin filtro', () => administracionApi.listarSolicitudesAsignacion(),
        '/api/administracion/solicitudes?pagina=1&tamanoPagina=20', 'GET'],
      ['obtenerSolicitudAsignacion', () => administracionApi.obtenerSolicitudAsignacion(7),
        '/api/administracion/solicitudes/7', 'GET'],
      ['listarCompatibles', () => administracionApi.listarCompatibles(7),
        '/api/administracion/solicitudes/7/especialistas-compatibles', 'GET'],
      ['asignarEspecialista', () => administracionApi.asignarEspecialista(7, 9),
        '/api/administracion/solicitudes/7/asignacion', 'POST', { idEspecialista: 9 }],
      ['listarCategoriasAdmin', () => administracionApi.listarCategoriasAdmin(),
        '/api/administracion/catalogo/categorias', 'GET'],
      ['crearCategoria', () => administracionApi.crearCategoria({ nombre: 'Nueva' }),
        '/api/administracion/catalogo/categorias', 'POST', { nombre: 'Nueva' }],
      ['actualizarCategoria', () => administracionApi.actualizarCategoria(1, { nombre: 'Editada' }),
        '/api/administracion/catalogo/categorias/1', 'PUT', { nombre: 'Editada' }],
      ['listarMarcasAdmin', () => administracionApi.listarMarcasAdmin(),
        '/api/administracion/catalogo/marcas', 'GET'],
      ['crearMarca', () => administracionApi.crearMarca({ nombre: 'Marca' }),
        '/api/administracion/catalogo/marcas', 'POST', { nombre: 'Marca' }],
      ['actualizarMarca', () => administracionApi.actualizarMarca(2, { activa: false }),
        '/api/administracion/catalogo/marcas/2', 'PUT', { activa: false }],
      ['listarTiposEvidenciaAdmin', () => administracionApi.listarTiposEvidenciaAdmin(),
        '/api/administracion/catalogo/tipos-evidencia', 'GET'],
      ['listarCategoriaMarcas', () => administracionApi.listarCategoriaMarcas(1),
        '/api/administracion/catalogo/categorias/1/marcas', 'GET'],
      ['vincularMarca', () => administracionApi.vincularMarca(1, 2, true),
        '/api/administracion/catalogo/categorias/1/marcas/2', 'PUT', { activa: true }],
      ['obtenerRequisitosAdmin', () => administracionApi.obtenerRequisitosAdmin(1),
        '/api/administracion/catalogo/categorias/1/requisitos', 'GET'],
      ['actualizarRequisitos', () => administracionApi.actualizarRequisitos(1, { campos: [] }),
        '/api/administracion/catalogo/categorias/1/requisitos', 'PUT', { campos: [] }],
      ['listarCriterios', () => administracionApi.listarCriterios(1),
        '/api/administracion/catalogo/categorias/1/criterios', 'GET'],
      ['crearCriterio', () => administracionApi.crearCriterio(1, { nombre: 'Criterio' }),
        '/api/administracion/catalogo/categorias/1/criterios', 'POST', { nombre: 'Criterio' }],
      ['actualizarCriterio', () => administracionApi.actualizarCriterio(3, { nombre: 'Editado' }),
        '/api/administracion/catalogo/criterios/3', 'PUT', { nombre: 'Editado' }],
      ['listarEspecialistasAdmin', () => administracionApi.listarEspecialistasAdmin(),
        '/api/administracion/especialistas', 'GET'],
      ['buscarUsuariosEspecialista', () => administracionApi.buscarUsuariosEspecialista('ana'),
        '/api/administracion/especialistas/usuarios?buscar=ana', 'GET'],
      ['buscarUsuariosEspecialista vacío', () => administracionApi.buscarUsuariosEspecialista(''),
        '/api/administracion/especialistas/usuarios?', 'GET'],
      ['crearEspecialista', () => administracionApi.crearEspecialista({ idUsuario: 1 }),
        '/api/administracion/especialistas', 'POST', { idUsuario: 1 }],
      ['actualizarEspecialista', () => administracionApi.actualizarEspecialista(4, { estado: 'ACTIVO' }),
        '/api/administracion/especialistas/4', 'PUT', { estado: 'ACTIVO' }],
    ]

    for (const [nombre, ejecutar, url, metodo, body] of casos) {
      const desde = calls.length
      await ejecutar()
      const datos = llamadasDeDatos(calls, desde)
      expect(datos, nombre).toHaveLength(1)
      expect(datos[0].url, nombre).toBe(url)
      expect(datos[0].options.method ?? 'GET', nombre).toBe(metodo)
      if (body === undefined) {
        expect(datos[0].options.body, nombre).toBeUndefined()
      } else {
        expect(JSON.parse(datos[0].options.body), nombre).toEqual(body)
        expect(datos[0].options.headers['Content-Type'], nombre).toBe('application/json')
      }
      if (metodo === 'GET') {
        expect(datos[0].options.headers['X-CSRF-Token'], nombre).toBeUndefined()
      } else {
        expect(datos[0].options.headers['X-CSRF-Token'], nombre).toBe('csrf-de-prueba')
      }
    }
  })

  it('propaga errores de la API administrativa', async () => {
    prepararFetch(() => json({ detail: 'Conflicto administrativo', errors: { nombre: ['Duplicado'] } }, 409))
    const error = await administracionApi.crearCategoria({ nombre: 'Duplicada' }).catch((fallo) => fallo)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(409)
    expect(error.message).toBe('Conflicto administrativo')
    expect(error.errors.nombre).toEqual(['Duplicado'])
  })
})

