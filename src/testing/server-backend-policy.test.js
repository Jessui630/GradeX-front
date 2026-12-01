// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

const serverPath = path.resolve('server.mjs')
const originalNodeEnv = process.env.NODE_ENV
const originalBackendOrigin = process.env.BACKEND_ORIGIN
let importSequence = 0
let serverModule

function importarServidor(etiqueta) {
  importSequence += 1
  return import(
    `${pathToFileURL(serverPath).href}?politica=${etiqueta}-${importSequence}`
  )
}

async function conEntorno(entorno, origen, accion) {
  const previoEntorno = process.env.NODE_ENV
  const previoOrigen = process.env.BACKEND_ORIGIN
  if (entorno === undefined) delete process.env.NODE_ENV
  else process.env.NODE_ENV = entorno
  if (origen === undefined) delete process.env.BACKEND_ORIGIN
  else process.env.BACKEND_ORIGIN = origen

  try {
    return await accion()
  } finally {
    if (previoEntorno === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previoEntorno
    if (previoOrigen === undefined) delete process.env.BACKEND_ORIGIN
    else process.env.BACKEND_ORIGIN = previoOrigen
  }
}

beforeAll(async () => {
  serverModule = await conEntorno('production', undefined, () =>
    importarServidor('base'),
  )
})

afterAll(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV
  else process.env.NODE_ENV = originalNodeEnv
  if (originalBackendOrigin === undefined) delete process.env.BACKEND_ORIGIN
  else process.env.BACKEND_ORIGIN = originalBackendOrigin
})

describe('política de entorno del backend', () => {
  it('clasifica solo entornos conocidos y falla cerrado con valores desconocidos', async () => {
    expect(serverModule.resolveRuntimeEnvironment('development')).toBe('development')
    expect(serverModule.resolveRuntimeEnvironment('test')).toBe('test')
    expect(serverModule.resolveRuntimeEnvironment('production')).toBe('production')
    expect(serverModule.resolveRuntimeEnvironment('staging')).toBe('unknown')
    expect(serverModule.resolveRuntimeEnvironment('')).toBe('unknown')
    await conEntorno(undefined, undefined, () => {
      expect(serverModule.resolveRuntimeEnvironment()).toBe('unknown')
    })
  })

  it('acepta HTTPS en producción y rechaza HTTP incluso en loopback', () => {
    const produccion = serverModule.validateBackendOrigin(
      'https://api.example.com',
      'production',
    )
    expect(produccion.url.protocol).toBe('https:')
    expect(produccion.loopback).toBe(false)

    expect(() =>
      serverModule.validateBackendOrigin('http://127.0.0.1:5048', 'production'),
    ).toThrow(/http en el entorno production/)
    expect(() =>
      serverModule.validateBackendOrigin('http://localhost:5048', 'production'),
    ).toThrow(/http en el entorno production/)
  })

  it('permite HTTP loopback solo en desarrollo y pruebas', () => {
    const desarrollo = serverModule.validateBackendOrigin(
      'http://127.0.0.1:5048',
      'development',
    )
    expect(desarrollo.url.protocol).toBe('http:')
    expect(desarrollo.loopback).toBe(true)

    const pruebas = serverModule.validateBackendOrigin(
      'http://[::1]:5048',
      'test',
    )
    expect(pruebas.url.protocol).toBe('http:')
    expect(pruebas.loopback).toBe(true)

    expect(() =>
      serverModule.validateBackendOrigin('http://192.168.1.10:5048', 'development'),
    ).toThrow(/https fuera de localhost\/loopback/)
    expect(() =>
      serverModule.validateBackendOrigin('http://127.0.0.1:5048', 'unknown'),
    ).toThrow(/http en el entorno unknown/)
  })

  it('rechaza configuraciones ausentes, inválidas o ambiguas', () => {
    expect(() => serverModule.validateBackendOrigin(undefined)).toThrow(
      /no está definido o está vacío/,
    )
    expect(() => serverModule.validateBackendOrigin('')).toThrow(
      /no está definido o está vacío/,
    )
    for (const origen of [
      'no-es-una-url',
      'ftp://api.example.com',
      'https://usuario:clave@api.example.com',
      'https://api.example.com?destino=otro',
      'https://api.example.com#fragmento',
    ]) {
      expect(() =>
        serverModule.validateBackendOrigin(origen, 'production'),
      ).toThrow()
    }
  })

  it('conserva el fallback HTTPS y no degrada el protocolo', () => {
    expect(serverModule.backendRuntimePolicy.environment).toBe('production')
    expect(serverModule.backendRuntimePolicy.protocol).toBe('https:')
    expect(serverModule.backendRuntimePolicy.loopback).toBe(false)
    expect(serverModule.backendRuntimePolicy.host).toContain('azurewebsites.net')
  })

  it('importa el servidor con HTTP loopback en desarrollo', async () => {
    const modulo = await conEntorno(
      'development',
      'http://127.0.0.1:5048',
      () => importarServidor('desarrollo'),
    )
    expect(modulo.backendRuntimePolicy.protocol).toBe('http:')
    expect(modulo.backendRuntimePolicy.loopback).toBe(true)
  })

  it('importa un backend IPv6 loopback de pruebas sin corchetes en la conexión', async () => {
    const modulo = await conEntorno('test', 'http://[::1]:5048', () =>
      importarServidor('ipv6'),
    )
    expect(modulo.backendRuntimePolicy.protocol).toBe('http:')
    expect(modulo.backendRuntimePolicy.host).toBe('[::1]:5048')
    expect(modulo.backendRuntimePolicy.loopback).toBe(true)
  })

  it('rechaza HTTP loopback al importar en producción', async () => {
    await expect(
      conEntorno('production', 'http://127.0.0.1:5048', () =>
        importarServidor('produccion'),
      ),
    ).rejects.toThrow(/http en el entorno production/)
  })

  it('rechaza HTTP loopback al importar con entorno desconocido', async () => {
    await expect(
      conEntorno('staging', 'http://127.0.0.1:5048', () =>
        importarServidor('staging'),
      ),
    ).rejects.toThrow(/http en el entorno unknown/)
  })

  it('acepta HTTPS al importar en producción y usa el fallback si falta la variable', async () => {
    const explicito = await conEntorno(
      'production',
      'https://api.example.com',
      () => importarServidor('https-explicito'),
    )
    expect(explicito.backendRuntimePolicy.protocol).toBe('https:')
    expect(explicito.backendRuntimePolicy.host).toBe('api.example.com')

    const fallback = await conEntorno('production', undefined, () =>
      importarServidor('https-fallback'),
    )
    expect(fallback.backendRuntimePolicy.protocol).toBe('https:')
    expect(fallback.backendRuntimePolicy.host).toContain('azurewebsites.net')
  })
})
