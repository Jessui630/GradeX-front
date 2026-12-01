import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const DEFAULT_REPORT_PATH = 'coverage/lcov.info'
const DEFAULT_PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
)

const USAGE = `Uso: node scripts/validate-lcov.mjs [coverage/lcov.info] [opciones]

Valida que coverage/lcov.info sea un reporte LCOV real, reciente y coherente
con la raíz del proyecto antes de invocar al scanner de SonarQube Cloud.

Opciones:
  --root <dir>               Raíz real del proyecto (por defecto, la del script).
  --max-age-minutes <n>      Edad máxima del reporte en minutos (0 desactiva).
  --require <archivo>        Exige un archivo exacto en el reporte (repetible).
  --require-prefix <prefijo> Exige al menos un archivo bajo el prefijo (repetible).
  -h, --help                 Muestra esta ayuda.`

function readValue(argv, index, option) {
  const value = argv[index]
  if (value === undefined || value.startsWith('--')) {
    throw new Error(`Falta el valor de ${option}.`)
  }
  return value
}

export function parseArgs(argv) {
  const options = {
    reportPath: DEFAULT_REPORT_PATH,
    root: DEFAULT_PROJECT_ROOT,
    maxAgeMinutes: 0,
    requireFiles: [],
    requirePrefixes: [],
    help: false,
  }
  let reportAssigned = false

  for (let index = 0; index < argv.length; index += 1) {
    const option = argv[index]
    if (option === '-h' || option === '--help') {
      options.help = true
    } else if (option === '--root') {
      options.root = readValue(argv, (index += 1), option)
    } else if (option === '--max-age-minutes') {
      const raw = readValue(argv, (index += 1), option)
      const minutes = Number(raw)
      if (!Number.isFinite(minutes) || minutes < 0) {
        throw new Error(`--max-age-minutes debe ser un número no negativo: ${raw}.`)
      }
      options.maxAgeMinutes = minutes
    } else if (option === '--require') {
      options.requireFiles.push(readValue(argv, (index += 1), option))
    } else if (option === '--require-prefix') {
      options.requirePrefixes.push(readValue(argv, (index += 1), option))
    } else if (option.startsWith('-')) {
      throw new Error(`Opción desconocida: ${option}.`)
    } else if (reportAssigned) {
      throw new Error(`Argumento inesperado: ${option}.`)
    } else {
      options.reportPath = option
      reportAssigned = true
    }
  }

  return options
}

function normalizeRelative(value) {
  return value.replace(/\\/g, '/').replace(/^\.\//, '')
}

function isAbsoluteLike(value) {
  return value.startsWith('/') || /^[A-Za-z]:\//.test(value)
}

function isSafeRelative(value) {
  const normalized = normalizeRelative(value)
  return (
    normalized.length > 0 &&
    !isAbsoluteLike(normalized) &&
    !normalized.split('/').includes('..')
  )
}

function isInside(root, candidate) {
  const relative = path.relative(root, candidate)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function emptyStats() {
  return {
    files: 0,
    lines: 0,
    coveredLines: 0,
    branches: 0,
    coveredBranches: 0,
  }
}

function buildResult({ errors, stats, reportPath, root }) {
  return {
    ok: errors.length === 0,
    errors,
    stats,
    reportPath,
    root,
  }
}

export async function validateLcov({
  reportPath = DEFAULT_REPORT_PATH,
  root = DEFAULT_PROJECT_ROOT,
  maxAgeMinutes = 0,
  requireFiles = [],
  requirePrefixes = [],
  now = Date.now(),
} = {}) {
  const errors = []
  const stats = emptyStats()
  const rootPath = path.resolve(root)
  const reportFilePath = path.resolve(rootPath, reportPath)

  let rootInfo
  try {
    rootInfo = await stat(rootPath)
  } catch {
    errors.push(`No existe la raíz del proyecto: ${rootPath}`)
    return buildResult({ errors, stats, reportPath: reportFilePath, root: rootPath })
  }
  if (!rootInfo.isDirectory()) {
    errors.push(`La raíz del proyecto no es un directorio: ${rootPath}`)
    return buildResult({ errors, stats, reportPath: reportFilePath, root: rootPath })
  }
  if (!isInside(rootPath, reportFilePath)) {
    errors.push(`El reporte está fuera de la raíz del proyecto: ${reportFilePath}`)
    return buildResult({ errors, stats, reportPath: reportFilePath, root: rootPath })
  }

  let reportInfo
  try {
    reportInfo = await stat(reportFilePath)
  } catch {
    errors.push(`No existe el reporte LCOV: ${reportFilePath}`)
    return buildResult({ errors, stats, reportPath: reportFilePath, root: rootPath })
  }
  if (!reportInfo.isFile()) {
    errors.push(`El reporte LCOV no es un archivo: ${reportFilePath}`)
    return buildResult({ errors, stats, reportPath: reportFilePath, root: rootPath })
  }
  if (reportInfo.size === 0) {
    errors.push(`El reporte LCOV está vacío: ${reportFilePath}`)
    return buildResult({ errors, stats, reportPath: reportFilePath, root: rootPath })
  }
  if (maxAgeMinutes > 0 && now - reportInfo.mtimeMs > maxAgeMinutes * 60_000) {
    errors.push(
      `El reporte LCOV tiene más de ${maxAgeMinutes} minutos y podría ser antiguo: ${reportFilePath}`,
    )
  }

  let content
  try {
    content = await readFile(reportFilePath, 'utf8')
  } catch {
    errors.push(`No se pudo leer el reporte LCOV: ${reportFilePath}`)
    return buildResult({ errors, stats, reportPath: reportFilePath, root: rootPath })
  }
  if (content.trim() === '') {
    errors.push(`El reporte LCOV no contiene datos: ${reportFilePath}`)
    return buildResult({ errors, stats, reportPath: reportFilePath, root: rootPath })
  }

  const records = []
  const lines = content.split(/\r?\n/)
  let current = null

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim()
    const lineNumber = index + 1
    if (line === '') continue

    if (line.startsWith('SF:')) {
      if (current) {
        errors.push(
          `El registro SF de la línea ${current.startLine} no termina con end_of_record.`,
        )
      }
      current = {
        sf: normalizeRelative(line.slice(3).trim()),
        startLine: lineNumber,
        da: new Map(),
        brda: [],
        ended: false,
      }
      records.push(current)
      continue
    }

    if (line === 'end_of_record') {
      if (!current) {
        errors.push(`end_of_record sin un SF previo en la línea ${lineNumber}.`)
      } else {
        current.ended = true
        current = null
      }
      continue
    }

    if (line.startsWith('DA:')) {
      if (!current) {
        errors.push(`Registro DA sin un SF previo en la línea ${lineNumber}.`)
        continue
      }
      const match = /^DA:(\d+),(\d+)$/.exec(line)
      if (!match) {
        errors.push(`Registro DA inválido en la línea ${lineNumber}: ${line}`)
        continue
      }
      const sourceLine = Number(match[1])
      const hits = Number(match[2])
      if (sourceLine <= 0) {
        errors.push(`Registro DA con línea inválida en la línea ${lineNumber}: ${line}`)
        continue
      }
      if (current.da.has(sourceLine)) {
        errors.push(
          `Registro DA duplicado para ${current.sf || 'un SF vacío'} en la línea ${sourceLine}.`,
        )
        continue
      }
      current.da.set(sourceLine, hits)
      continue
    }

    if (line.startsWith('BRDA:')) {
      if (!current) {
        errors.push(`Registro BRDA sin un SF previo en la línea ${lineNumber}.`)
        continue
      }
      const match = /^BRDA:(\d+),([^,]+),([^,]+),(.+)$/.exec(line)
      if (!match) {
        errors.push(`Registro BRDA inválido en la línea ${lineNumber}: ${line}`)
        continue
      }
      const sourceLine = Number(match[1])
      const taken = match[4].trim()
      if (sourceLine <= 0) {
        errors.push(`Registro BRDA con línea inválida en la línea ${lineNumber}: ${line}`)
        continue
      }
      if (taken !== '-' && !/^\d+$/.test(taken)) {
        errors.push(`Registro BRDA con conteo inválido en la línea ${lineNumber}: ${line}`)
        continue
      }
      current.brda.push({ sourceLine, taken })
    }
  }

  if (current) {
    errors.push(
      `El registro SF de la línea ${current.startLine} no termina con end_of_record.`,
    )
  }
  if (records.length === 0) {
    errors.push('El reporte LCOV no contiene registros SF.')
  }

  stats.files = records.length
  for (const record of records) {
    stats.lines += record.da.size
    for (const hits of record.da.values()) {
      if (hits > 0) stats.coveredLines += 1
    }
    stats.branches += record.brda.length
    for (const branch of record.brda) {
      if (branch.taken !== '-' && Number(branch.taken) > 0) {
        stats.coveredBranches += 1
      }
    }
  }

  if (stats.lines === 0) {
    errors.push('El reporte LCOV no contiene líneas instrumentadas (DA).')
  }
  if (stats.coveredLines === 0) {
    errors.push('El reporte LCOV no contiene ninguna línea cubierta (DA con conteo > 0).')
  }
  if (stats.branches === 0) {
    errors.push('El reporte LCOV no contiene registros BRDA para verificar ramas.')
  }

  const seen = new Set()
  for (const record of records) {
    const sf = record.sf
    if (!isSafeRelative(sf)) {
      errors.push(`El registro SF contiene una ruta no relativa o insegura: ${sf || '(vacía)'}`)
      continue
    }
    if (!record.ended) {
      errors.push(`El registro SF no termina con end_of_record: ${sf}`)
    }
    if (record.da.size === 0) {
      errors.push(`El registro SF no contiene líneas instrumentadas (DA): ${sf}`)
    }
    if (seen.has(sf)) {
      errors.push(`El reporte LCOV contiene un SF duplicado: ${sf}`)
      continue
    }
    seen.add(sf)

    const absoluteSource = path.resolve(rootPath, sf)
    if (!isInside(rootPath, absoluteSource)) {
      errors.push(`La ruta SF apunta fuera de la raíz del proyecto: ${sf}`)
      continue
    }

    let source
    try {
      const sourceInfo = await stat(absoluteSource)
      if (!sourceInfo.isFile()) throw new Error('No es un archivo')
      source = await readFile(absoluteSource, 'utf8')
    } catch {
      errors.push(`La ruta SF no corresponde a un archivo existente: ${sf}`)
      continue
    }

    const sourceLines = source.split(/\r?\n/).length
    for (const sourceLine of record.da.keys()) {
      if (sourceLine > sourceLines) {
        errors.push(
          `El registro DA:${sourceLine} excede las ${sourceLines} líneas de ${sf}.`,
        )
      }
    }
    for (const branch of record.brda) {
      if (branch.sourceLine > sourceLines) {
        errors.push(
          `El registro BRDA:${branch.sourceLine} excede las ${sourceLines} líneas de ${sf}.`,
        )
      }
    }
  }

  for (const required of requireFiles) {
    const normalized = normalizeRelative(required)
    if (!isSafeRelative(normalized)) {
      errors.push(`La ruta requerida no es relativa o es insegura: ${required}`)
      continue
    }
    if (!seen.has(normalized)) {
      errors.push(`Falta el archivo requerido en el reporte LCOV: ${normalized}`)
    }
  }

  for (const prefix of requirePrefixes) {
    const normalized = normalizeRelative(prefix)
    if (!isSafeRelative(normalized)) {
      errors.push(`El prefijo requerido no es relativo o es inseguro: ${prefix}`)
      continue
    }
    const base = normalized.endsWith('/') ? normalized : `${normalized}/`
    const found = [...seen].some(
      (sf) => sf === normalized || sf.startsWith(base),
    )
    if (!found) {
      errors.push(`Falta al menos un archivo bajo el prefijo requerido: ${normalized}`)
    }
  }

  return buildResult({ errors, stats, reportPath: reportFilePath, root: rootPath })
}

export function formatSummary(result) {
  const { files, lines, coveredLines, branches, coveredBranches } = result.stats
  return `LCOV válido: ${files} archivos, ${coveredLines}/${lines} líneas cubiertas, ${coveredBranches}/${branches} ramas cubiertas.`
}

const DEFAULT_IO = { log: console.log, error: console.error }

export async function main(
  argv = process.argv.slice(2),
  io = DEFAULT_IO,
) {
  let options
  try {
    options = parseArgs(argv)
  } catch (error) {
    io.error(`Error: ${error.message}`)
    return 2
  }

  if (options.help) {
    io.log(USAGE)
    return 0
  }

  const result = await validateLcov(options)
  if (!result.ok) {
    io.error('La validación del reporte LCOV falló:')
    for (const error of result.errors) {
      io.error(`- ${error}`)
    }
    return 1
  }

  io.log(formatSummary(result))
  return 0
}

const entryPoint = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href
  : ''
if (entryPoint === import.meta.url) {
  const exitCode = await main()
  process.exitCode = exitCode
}
