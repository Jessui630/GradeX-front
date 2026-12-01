import { mkdtempSync, mkdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createArtifactManifest, main as createManifestMain } from '../../scripts/create-artifact-manifest.mjs'
import { main as verifyMain, verifyArtifactDirectory } from '../../scripts/verify-artifact-contents.mjs'

const tempRoots = []
const expected = {
  expectedSha: 'a0b9d165283ecce84ac07cf7b30d106a1383fd0b',
  expectedRef: 'refs/pull/40/merge',
  expectedRunId: '46361073572',
  expectedRunAttempt: '1',
}

function makeArtifact(overrides = {}) {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'gradex-artifact-'))
  tempRoots.push(directory)
  const files = {
    'build-info.json': JSON.stringify({
      commit: expected.expectedSha,
      ref: expected.expectedRef,
      runId: expected.expectedRunId,
      runAttempt: expected.expectedRunAttempt,
      ...overrides.buildInfo,
    }),
    'server.mjs': 'console.log("server")\n',
    'package.json': '{"name":"gradex-artifact"}\n',
    'dist/index.html': '<!doctype html><html></html>\n',
    'dist/sw.js': 'self.addEventListener("install", () => {})\n',
    'dist/manifest.webmanifest': '{"name":"GradeX"}\n',
    'dist/assets/app.js': 'console.log("app")\n',
    'dist/assets/app.css': 'body { color: black; }\n',
  }
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(directory, name)
    mkdirSync(path.dirname(full), { recursive: true })
    writeFileSync(full, content)
  }
  for (const name of overrides.remove ?? []) {
    unlinkSync(path.join(directory, name))
  }
  for (const [name, content] of Object.entries(overrides.extra ?? {})) {
    const full = path.join(directory, name)
    mkdirSync(path.dirname(full), { recursive: true })
    writeFileSync(full, content)
  }
  createArtifactManifest(directory)
  return directory
}

function verify(directory, overrides = {}) {
  return verifyArtifactDirectory({ directory, ...expected, ...overrides })
}

afterEach(() => {
  for (const directory of tempRoots.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('Verificación no productiva de artefactos', () => {
  it('acepta un paquete válido correlacionado con run y SHA', () => {
    const result = verify(makeArtifact())
    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
    expect(result.files).toContain('dist/assets/app.js')
  })

  it('ordena las rutas por unidad de código sin depender del locale', () => {
    const directory = makeArtifact({
      extra: {
        'dist/zeta.txt': 'z\n',
        'dist/alpha.txt': 'a\n',
        'dist/Árbol.txt': 'a\n',
      },
    })
    const manifest = createArtifactManifest(directory)
    expect(manifest.files.map((entry) => entry.path)).toEqual([
      'build-info.json',
      'dist/alpha.txt',
      'dist/assets/app.css',
      'dist/assets/app.js',
      'dist/index.html',
      'dist/manifest.webmanifest',
      'dist/sw.js',
      'dist/zeta.txt',
      'dist/Árbol.txt',
      'package.json',
      'server.mjs',
    ])
  })

  it('rechaza SHA, ref, run o intento incorrectos', () => {
    expect(verify(makeArtifact({ buildInfo: { commit: 'b'.repeat(40) } })).ok).toBe(false)
    expect(verify(makeArtifact({ buildInfo: { ref: 'refs/heads/develop' } })).ok).toBe(false)
    expect(verify(makeArtifact({ buildInfo: { runId: '1' } })).ok).toBe(false)
    expect(verify(makeArtifact({ buildInfo: { runAttempt: '2' } })).ok).toBe(false)
  })

  it('rechaza archivos requeridos ausentes', () => {
    const result = verify(makeArtifact({ remove: ['dist/index.html', 'server.mjs'] }))
    expect(result.ok).toBe(false)
    expect(result.errors.join('\n')).toMatch(/falta archivo requerido/)
  })

  it('rechaza archivos prohibidos, vacíos y assets incompletos', () => {
    const prohibited = verify(makeArtifact({ extra: { '.env': 'SECRET=1\n' } }))
    expect(prohibited.ok).toBe(false)
    expect(prohibited.errors.join('\n')).toMatch(/archivo prohibido/)
    const empty = verify(makeArtifact({ extra: { 'dist/assets/empty.js': '' } }))
    expect(empty.ok).toBe(false)
    expect(empty.errors.join('\n')).toMatch(/archivo vacío/)
    const noCss = verify(makeArtifact({ remove: ['dist/assets/app.css'] }))
    expect(noCss.ok).toBe(false)
    expect(noCss.errors.join('\n')).toMatch(/falta un asset CSS/)
  })

  it('rechaza contenido alterado, archivos adicionales y manifiesto manipulado', () => {
    const modified = makeArtifact()
    writeFileSync(path.join(modified, 'dist/index.html'), 'tampered\n')
    expect(verify(modified).errors.join('\n')).toMatch(/contenido alterado/)

    const extra = makeArtifact()
    writeFileSync(path.join(extra, 'dist/assets/extra.js'), 'extra\n')
    expect(verify(extra).errors.join('\n')).toMatch(/no declarado en el manifiesto/)

    const manifest = makeArtifact()
    writeFileSync(path.join(manifest, 'artifact-manifest.json'), '{"version":1,"files":[]}\n')
    expect(verify(manifest).errors.join('\n')).toMatch(/no declarado en el manifiesto/)
  })

  it('rechaza un directorio inexistente y build-info inválido', () => {
    expect(verify(path.join(os.tmpdir(), 'gradex-artifact-does-not-exist')).ok).toBe(false)
    const invalid = verify(makeArtifact({ extra: { 'build-info.json': '{invalid' } }))
    expect(invalid.ok).toBe(false)
    expect(invalid.errors.join('\n')).toMatch(/build-info.json inválido/)
  })

  it('rechaza metadatos JSON falsy o no objeto', () => {
    for (const value of ['null', 'false', '0']) {
      const manifest = makeArtifact()
      writeFileSync(path.join(manifest, 'artifact-manifest.json'), `${value}\n`)
      expect(verify(manifest).errors.join('\n')).toMatch(/artifact-manifest.json inválido/)

      const buildInfo = makeArtifact()
      writeFileSync(path.join(buildInfo, 'build-info.json'), `${value}\n`)
      expect(verify(buildInfo).errors.join('\n')).toMatch(/build-info.json inválido/)
    }
  })

  it('rechaza manifiestos con formato, duplicados, rutas reservadas o faltantes', () => {
    const invalidVersion = makeArtifact()
    writeFileSync(
      path.join(invalidVersion, 'artifact-manifest.json'),
      JSON.stringify({ version: 2, files: [] }),
    )
    expect(verify(invalidVersion).errors.join('\n')).toMatch(/formato inválido/)

    const duplicate = makeArtifact()
    writeFileSync(
      path.join(duplicate, 'artifact-manifest.json'),
      JSON.stringify({
        version: 1,
        files: [
          { path: 'build-info.json', sha256: 'a'.repeat(64), size: 1 },
          { path: 'build-info.json', sha256: 'a'.repeat(64), size: 1 },
        ],
      }),
    )
    expect(verify(duplicate).errors.join('\n')).toMatch(/duplicada o reservada/)

    const reserved = makeArtifact()
    writeFileSync(
      path.join(reserved, 'artifact-manifest.json'),
      JSON.stringify({
        version: 1,
        files: [{ path: 'artifact-manifest.json', sha256: 'a'.repeat(64), size: 1 }],
      }),
    )
    expect(verify(reserved).errors.join('\n')).toMatch(/duplicada o reservada/)

    const missing = makeArtifact()
    writeFileSync(
      path.join(missing, 'artifact-manifest.json'),
      JSON.stringify({
        version: 1,
        files: [{ path: 'missing.txt', sha256: 'a'.repeat(64), size: 1 }],
      }),
    )
    expect(verify(missing).errors.join('\n')).toMatch(/falta archivo declarado/)
  })

  it('rechaza directorios prohibidos y rutas que no son directorios', () => {
    const prohibitedDir = verify(makeArtifact({ extra: { '.git/config': 'x\n' } }))
    expect(prohibitedDir.ok).toBe(false)
    expect(prohibitedDir.errors.join('\n')).toMatch(/directorio prohibido/)
    const filePath = makeArtifact()
    expect(verify(path.join(filePath, 'server.mjs')).ok).toBe(false)
  })

  it('ejecuta las interfaces CLI con éxito y error', () => {
    const io = { log: vi.fn(), error: vi.fn() }
    expect(createManifestMain([], io)).toBe(2)
    const directory = makeArtifact()
    expect(createManifestMain([directory], io)).toBe(0)
    expect(verifyMain([], io)).toBe(2)
    expect(verifyMain([
      directory,
      expected.expectedSha,
      expected.expectedRef,
      expected.expectedRunId,
      expected.expectedRunAttempt,
    ], io)).toBe(0)
    expect(verifyMain([path.join(directory, 'missing')], io)).toBe(1)
  })
})
