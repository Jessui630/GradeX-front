import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

const MANIFEST_NAME = 'artifact-manifest.json'
const REQUIRED_FILES = [
  MANIFEST_NAME,
  'build-info.json',
  'server.mjs',
  'package.json',
  'dist/index.html',
  'dist/sw.js',
  'dist/manifest.webmanifest',
]
const PROHIBITED_NAMES = new Set([
  '.env',
  '.git',
  '.DS_Store',
  'node_modules',
  'id_rsa',
  'id_ed25519',
])
const PROHIBITED_EXTENSIONS = new Set(['.pem', '.key', '.p12', '.pfx', '.zip', '.sha256'])

function isInside(root, candidate) {
  const relative = path.relative(root, candidate)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function walk(directory, root, errors, files) {
  for (const name of readdirSync(directory)) {
    const full = path.join(directory, name)
    const relative = path.relative(root, full).replace(/\\/g, '/')
    if (!isInside(root, full)) {
      errors.push(`ruta fuera del artefacto: ${relative}`)
      continue
    }
    const info = lstatSync(full)
    if (info.isSymbolicLink()) {
      errors.push(`symlink no permitido: ${relative}`)
      continue
    }
    if (info.isDirectory()) {
      if (PROHIBITED_NAMES.has(name)) errors.push(`directorio prohibido: ${relative}`)
      walk(full, root, errors, files)
      continue
    }
    if (!info.isFile()) {
      errors.push(`entrada no regular: ${relative}`)
      continue
    }
    files.push(relative)
    if (PROHIBITED_NAMES.has(name) || PROHIBITED_EXTENSIONS.has(path.extname(name).toLowerCase())) {
      errors.push(`archivo prohibido: ${relative}`)
    }
    if (info.size === 0) errors.push(`archivo vacío: ${relative}`)
  }
}

export function verifyArtifactDirectory({
  directory,
  expectedSha,
  expectedRef,
  expectedRunId,
  expectedRunAttempt,
}) {
  const errors = []
  const root = path.resolve(directory)
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return { ok: false, errors: [`directorio de artefacto inexistente: ${directory}`], files: [] }
  }
  const files = []
  walk(root, root, errors, files)

  for (const required of REQUIRED_FILES) {
    if (!files.includes(required)) errors.push(`falta archivo requerido: ${required}`)
  }
  const assets = files.filter((file) => file.startsWith('dist/assets/'))
  if (!assets.some((file) => file.endsWith('.js'))) errors.push('falta un asset JS en dist/assets')
  if (!assets.some((file) => file.endsWith('.css'))) errors.push('falta un asset CSS en dist/assets')

  let manifest = null
  try {
    const parsed = JSON.parse(readFileSync(path.join(root, MANIFEST_NAME), 'utf8'))
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('se esperaba un objeto JSON')
    }
    manifest = parsed
  } catch (error) {
    errors.push(`artifact-manifest.json inválido: ${error.message}`)
  }
  if (manifest) {
    if (manifest.version !== 1 || !Array.isArray(manifest.files)) {
      errors.push('artifact-manifest.json tiene un formato inválido')
    } else {
      const actual = new Set(files.filter((file) => file !== MANIFEST_NAME))
      const declared = new Set()
      for (const entry of manifest.files) {
        if (!entry || typeof entry.path !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256 ?? '')) {
          errors.push('artifact-manifest.json contiene una entrada inválida')
          continue
        }
        if (entry.path === MANIFEST_NAME || declared.has(entry.path)) {
          errors.push(`artifact-manifest.json contiene una ruta duplicada o reservada: ${entry.path}`)
          continue
        }
        declared.add(entry.path)
        if (!actual.has(entry.path)) {
          errors.push(`falta archivo declarado en el manifiesto: ${entry.path}`)
          continue
        }
        const content = readFileSync(path.join(root, entry.path))
        const digest = createHash('sha256').update(content).digest('hex')
        if (digest !== entry.sha256 || content.length !== entry.size) {
          errors.push(`contenido alterado respecto del manifiesto: ${entry.path}`)
        }
      }
      for (const file of actual) {
        if (!declared.has(file)) errors.push(`archivo no declarado en el manifiesto: ${file}`)
      }
    }
  }

  let buildInfo = null
  try {
    const parsed = JSON.parse(readFileSync(path.join(root, 'build-info.json'), 'utf8'))
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('se esperaba un objeto JSON')
    }
    buildInfo = parsed
  } catch (error) {
    errors.push(`build-info.json inválido: ${error.message}`)
  }
  if (buildInfo) {
    const expected = {
      commit: expectedSha,
      ref: expectedRef,
      runId: expectedRunId,
      runAttempt: expectedRunAttempt,
    }
    for (const [field, value] of Object.entries(expected)) {
      if (value !== undefined && buildInfo[field] !== value) {
        errors.push(`build-info.${field} no coincide: esperado ${value}, recibido ${buildInfo[field]}`)
      }
    }
  }
  return { ok: errors.length === 0, errors, files }
}

export function main(argv = process.argv.slice(2), io = console) {
  const [directory, expectedSha, expectedRef, expectedRunId, expectedRunAttempt] = argv
  if (!directory) {
    io.error('Uso: node scripts/verify-artifact-contents.mjs <dir> [sha] [ref] [runId] [runAttempt]')
    return 2
  }
  const result = verifyArtifactDirectory({
    directory,
    expectedSha,
    expectedRef,
    expectedRunId,
    expectedRunAttempt,
  })
  if (!result.ok) {
    io.error('Verificación de artefacto falló:')
    for (const error of result.errors) io.error(`- ${error}`)
    return 1
  }
  io.log(`Artefacto válido: ${result.files.length} archivos verificados.`)
  return 0
}

const entryPoint = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href
  : ''
if (entryPoint === import.meta.url) {
  process.exitCode = main()
}
