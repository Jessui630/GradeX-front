// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import process from 'node:process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const script = path.resolve(process.cwd(), 'scripts', 'verify-production-build.mjs')
let directorio
let argvOriginal
let exitOriginal

async function crearBuildValido() {
  directorio = await mkdtemp(path.join(os.tmpdir(), 'gradex-build-'))
  await mkdir(path.join(directorio, 'assets'), { recursive: true })
  await writeFile(
    path.join(directorio, 'index.html'),
    '<!doctype html><html><body><div id="root"></div><script src="/assets/index.js"></script><link rel="stylesheet" href="/assets/index.css"></body></html>',
  )
  await writeFile(
    path.join(directorio, 'assets', 'index.js'),
    'Decide con criterio Inicia sesión Crear cuenta Mis solicitudes Nueva evaluación Perfil',
  )
  await writeFile(path.join(directorio, 'assets', 'index.css'), 'body{margin:0}')
  await writeFile(path.join(directorio, 'sw.js'), 'self.addEventListener("fetch", () => {})')
  await writeFile(path.join(directorio, 'manifest.webmanifest'), '{"name":"GradeX"}')
}

async function importarScript(sufijo) {
  return import(`${pathToFileURL(script).href}?caso=${sufijo}`)
}

async function crearEnlaceDirectorio(destino, enlace) {
  const type = process.platform === 'win32' ? 'junction' : 'dir'
  await symlink(destino, enlace, type)
}

describe('scripts/verify-production-build.mjs', () => {
  beforeEach(() => {
    argvOriginal = [...process.argv]
    exitOriginal = process.exit
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(process, 'exit').mockImplementation((codigo) => {
      throw new Error(`exit-${codigo}`)
    })
  })

  afterEach(async () => {
    process.argv = argvOriginal
    process.exit = exitOriginal
    vi.restoreAllMocks()
    if (directorio) await rm(directorio, { recursive: true, force: true })
    directorio = undefined
  })

  it('acepta un build con React, assets, PWA y manifest válido', async () => {
    await crearBuildValido()
    process.argv = [...argvOriginal.slice(0, 2), directorio]

    await expect(importarScript('valido')).resolves.toBeDefined()
    expect(process.exit).not.toHaveBeenCalled()
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Build de producción verificado'))
  })

  it('rechaza referencias de assets que escapan del build', async () => {
    await crearBuildValido()
    await writeFile(
      path.join(directorio, 'index.html'),
      '<!doctype html><html><body><div id="root"></div><script src="/assets/index.js"></script><link rel="stylesheet" href="/assets/index.css"><script src="/assets/../../outside.js"></script></body></html>',
    )
    process.argv = [...argvOriginal.slice(0, 2), directorio]

    await expect(importarScript('traversal')).rejects.toThrow('exit-1')
    expect(console.error.mock.calls.flat().join('\n')).toContain(
      'El asset referenciado apunta fuera del build',
    )
  })

  it('rechaza un asset que es un symlink fuera de la raíz', async () => {
    await crearBuildValido()
    const outsideDir = await mkdtemp(path.join(os.tmpdir(), 'gradex-outside-'))
    const outsideFile = path.join(outsideDir, 'outside.js')
    await writeFile(outsideFile, 'contenido fuera del build')
    const asset = path.join(directorio, 'assets', 'index.js')
    await rm(asset)

    try {
      await symlink(outsideFile, asset)
    } catch (error) {
      await rm(outsideDir, { recursive: true, force: true })
      if (error.code === 'EPERM' || error.code === 'EACCES') {
        // Windows sin privilegios de symlink: el enlace externo de directorio
        // se cubre de forma obligatoria con la prueba de junction posterior.
        console.warn('symlink de archivo no disponible; se ejecuta la variante junction.')
        return
      }
      throw error
    }

    try {
      process.argv = [...argvOriginal.slice(0, 2), directorio]
      await expect(importarScript('symlink')).rejects.toThrow('exit-1')
    } finally {
      await rm(outsideDir, { recursive: true, force: true })
    }
  })

  it('rechaza una raíz de build inexistente', async () => {
    directorio = path.join(os.tmpdir(), `gradex-build-inexistente-${Date.now()}`)
    process.argv = [...argvOriginal.slice(0, 2), directorio]

    await expect(importarScript('sin-raiz')).rejects.toThrow('exit-1')
    expect(console.error.mock.calls.flat().join('\n')).toContain(
      'No existe el directorio de assets compilados',
    )
  })

  it('rechaza un build vacío sin index, assets ni service worker', async () => {
    directorio = await mkdtemp(path.join(os.tmpdir(), 'gradex-build-vacio-'))
    process.argv = [...argvOriginal.slice(0, 2), directorio]

    await expect(importarScript('vacio')).rejects.toThrow('exit-1')
    expect(process.exit).toHaveBeenCalledWith(1)
    expect(console.error).toHaveBeenCalledWith('Verificación del build de producción falló:')
  })

  it('rechaza un manifest inválido y un bundle sin las pantallas requeridas', async () => {
    await crearBuildValido()
    await writeFile(path.join(directorio, 'manifest.webmanifest'), '{invalido')
    await writeFile(path.join(directorio, 'assets', 'index.js'), 'bundle mínimo')
    process.argv = [...argvOriginal.slice(0, 2), directorio]

    await expect(importarScript('manifest')).rejects.toThrow('exit-1')
    const errores = console.error.mock.calls.flat().join('\n')
    expect(errores).toContain('El manifest PWA no contiene JSON válido.')
    expect(errores).toContain('El bundle no contiene la pantalla real esperada')
  })

  it('rechaza un directorio de assets enlazado fuera de la raíz', async () => {
    await crearBuildValido()
    const outsideDir = await mkdtemp(path.join(os.tmpdir(), 'gradex-assets-outside-'))
    const assetsLink = path.join(directorio, 'assets')
    await writeFile(
      path.join(outsideDir, 'index.js'),
      'Decide con criterio Inicia sesión Crear cuenta Mis solicitudes Nueva evaluación Perfil',
    )
    await writeFile(path.join(outsideDir, 'index.css'), 'body{margin:0}')

    try {
      await rm(assetsLink, { recursive: true, force: true })
      await crearEnlaceDirectorio(outsideDir, assetsLink)
      process.argv = [...argvOriginal.slice(0, 2), directorio]

      await expect(importarScript('junction')).rejects.toThrow('exit-1')
      const errores = console.error.mock.calls.flat().join('\n')
      expect(errores).toContain('No existe el directorio de assets compilados')
    } finally {
      await rm(assetsLink, { recursive: true, force: true })
      await rm(outsideDir, { recursive: true, force: true })
    }
  })

  it('rechaza un directorio hermano aunque comparta el prefijo de la raíz', async () => {
    await crearBuildValido()
    const sibling = `${directorio}-externo`
    const relativeRef = `/assets/../../${path.basename(sibling)}/assets/index.js`
    await mkdir(path.join(sibling, 'assets'), { recursive: true })
    await writeFile(
      path.join(sibling, 'assets', 'index.js'),
      'Decide con criterio Inicia sesión Crear cuenta Mis solicitudes Nueva evaluación Perfil',
    )
    await writeFile(path.join(sibling, 'assets', 'index.css'), 'body{margin:0}')
    await writeFile(
      path.join(directorio, 'index.html'),
      `<!doctype html><html><body><div id="root"></div><script src="/assets/index.js"></script><link rel="stylesheet" href="/assets/index.css"><script src="${relativeRef}"></script></body></html>`,
    )

    try {
      process.argv = [...argvOriginal.slice(0, 2), directorio]
      await expect(importarScript('hermano')).rejects.toThrow('exit-1')
      expect(console.error.mock.calls.flat().join('\n')).toContain(
        'El asset referenciado apunta fuera del build',
      )
    } finally {
      await rm(sibling, { recursive: true, force: true })
    }
  })

  it('rechaza un bundle JavaScript vacío sin concatenarlo', async () => {
    await crearBuildValido()
    await writeFile(path.join(directorio, 'assets', 'index.js'), '')
    process.argv = [...argvOriginal.slice(0, 2), directorio]

    await expect(importarScript('bundle-vacio')).rejects.toThrow('exit-1')
    expect(console.error.mock.calls.flat().join('\n')).toContain(
      'El bundle JavaScript está vacío',
    )
  })

  it('rechaza un directorio de assets que no es un directorio', async () => {
    await crearBuildValido()
    const assets = path.join(directorio, 'assets')
    await rm(assets, { recursive: true, force: true })
    await writeFile(assets, 'no es un directorio')
    process.argv = [...argvOriginal.slice(0, 2), directorio]

    await expect(importarScript('assets-archivo')).rejects.toThrow('exit-1')
    expect(console.error.mock.calls.flat().join('\n')).toContain(
      'No existe el directorio de assets compilados',
    )
  })
})

