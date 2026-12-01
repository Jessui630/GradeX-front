import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

export const MANIFEST_NAME = 'artifact-manifest.json'

function walk(directory, root, files) {
  for (const name of readdirSync(directory)) {
    const full = path.join(directory, name)
    const relative = path.relative(root, full).replace(/\\/g, '/')
    const info = lstatSync(full)
    if (info.isSymbolicLink()) throw new Error(`symlink no permitido: ${relative}`)
    if (info.isDirectory()) {
      walk(full, root, files)
    } else if (info.isFile()) {
      files.push(relative)
    }
  }
}

export function createArtifactManifest(directory) {
  const root = path.resolve(directory)
  const files = []
  walk(root, root, files)
  const entries = files
    .filter((file) => file !== MANIFEST_NAME)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((file) => {
      const content = readFileSync(path.join(root, file))
      return {
        path: file,
        sha256: createHash('sha256').update(content).digest('hex'),
        size: content.length,
      }
    })
  const manifest = { version: 1, files: entries }
  writeFileSync(path.join(root, MANIFEST_NAME), `${JSON.stringify(manifest, null, 2)}\n`)
  return manifest
}

export function main(argv = process.argv.slice(2), io = console) {
  const [directory] = argv
  if (!directory) {
    io.error(`Uso: node scripts/create-artifact-manifest.mjs <dir>`)
    return 2
  }
  const manifest = createArtifactManifest(directory)
  io.log(`Manifiesto creado: ${manifest.files.length} archivos.`)
  return 0
}

const entryPoint = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href
  : ''
if (entryPoint === import.meta.url) {
  process.exitCode = main()
}
