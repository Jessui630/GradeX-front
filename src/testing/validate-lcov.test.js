// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  formatSummary,
  main,
  parseArgs,
  validateLcov,
} from '../../scripts/validate-lcov.mjs'

let root

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'gradex-lcov-'))
  await mkdir(path.join(root, 'src'), { recursive: true })
  await mkdir(path.join(root, 'scripts'), { recursive: true })
  await writeFile(
    path.join(root, 'src', 'example.js'),
    'export const value = 1\nexport const other = 2\n',
  )
  await writeFile(path.join(root, 'server.mjs'), 'export const server = true\n')
  await writeFile(
    path.join(root, 'scripts', 'verify-production-build.mjs'),
    'export const verify = true\n',
  )
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

function record(
  sf = 'src/example.js',
  { da = ['DA:1,1'], brda = ['BRDA:1,0,0,1'] } = {},
) {
  return [`SF:${sf}`, ...da, ...brda, 'end_of_record'].join('\n')
}

function report(...records) {
  return ['TN:', ...records, ''].join('\n')
}

async function writeReport(
  content,
  relativePath = path.join('coverage', 'lcov.info'),
) {
  const reportPath = path.join(root, relativePath)
  await mkdir(path.dirname(reportPath), { recursive: true })
  await writeFile(reportPath, content)
  return reportPath
}

async function validate(content, options = {}) {
  const reportPath = await writeReport(content)
  return validateLcov({ reportPath, root, ...options })
}

describe('validateLcov', () => {
  it('acepta un reporte LCOV real con líneas y ramas cubiertas', async () => {
    const result = await validate(
      report(
        record('src/example.js', {
          da: ['DA:1,1', 'DA:2,0'],
          brda: ['BRDA:1,0,0,1', 'BRDA:2,0,1,0'],
        }),
      ),
    )

    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
    expect(result.stats).toEqual({
      files: 1,
      lines: 2,
      coveredLines: 1,
      branches: 2,
      coveredBranches: 1,
    })
    expect(formatSummary(result)).toContain('1/2 líneas cubiertas')
  })

  it('exige los archivos y prefijos que forman parte del alcance de Sonar', async () => {
    const content = report(
      record('src/example.js'),
      record('server.mjs'),
      record('scripts/verify-production-build.mjs'),
    )
    const result = await validate(content, {
      requireFiles: ['server.mjs', 'scripts/verify-production-build.mjs'],
      requirePrefixes: ['src/'],
    })

    expect(result.ok).toBe(true)
    expect(result.stats.files).toBe(3)

    const missing = await validate(content, {
      requireFiles: ['scripts/otro.mjs'],
      requirePrefixes: ['e2e/'],
    })
    expect(missing.ok).toBe(false)
    expect(missing.errors.join('\n')).toContain('Falta el archivo requerido')
    expect(missing.errors.join('\n')).toContain('Falta al menos un archivo')
  })

  it('rechaza un reporte inexistente, vacío o sin registros SF', async () => {
    const missing = await validateLcov({
      reportPath: path.join(root, 'coverage', 'missing.info'),
      root,
    })
    expect(missing.ok).toBe(false)
    expect(missing.errors.join('\n')).toContain('No existe el reporte LCOV')

    const empty = await validate('')
    expect(empty.ok).toBe(false)
    expect(empty.errors.join('\n')).toContain('está vacío')

    const withoutSf = await validate('TN:\nDA:1,1\nend_of_record\n')
    expect(withoutSf.ok).toBe(false)
    expect(withoutSf.errors.join('\n')).toContain('no contiene registros SF')
  })

  it('rechaza un reporte sin DA, sin líneas cubiertas o sin BRDA', async () => {
    const withoutDa = await validate(
      report(record('src/example.js', { da: [] })),
    )
    expect(withoutDa.ok).toBe(false)
    expect(withoutDa.errors.join('\n')).toContain('no contiene líneas instrumentadas')

    const withoutCovered = await validate(
      report(record('src/example.js', { da: ['DA:1,0'] })),
    )
    expect(withoutCovered.ok).toBe(false)
    expect(withoutCovered.errors.join('\n')).toContain('ninguna línea cubierta')

    const withoutBranches = await validate(
      report(record('src/example.js', { brda: [] })),
    )
    expect(withoutBranches.ok).toBe(false)
    expect(withoutBranches.errors.join('\n')).toContain('no contiene registros BRDA')
  })

  it('rechaza rutas inexistentes, absolutas, con traversal o fuera de la raíz', async () => {
    const cases = [
      ['src/missing.js', 'no corresponde a un archivo existente'],
      ['C:\\repo\\src\\example.js', 'ruta no relativa o insegura'],
      ['/etc/passwd', 'ruta no relativa o insegura'],
      ['../outside.js', 'ruta no relativa o insegura'],
    ]

    for (const [sf, message] of cases) {
      const result = await validate(report(record(sf)))
      expect(result.ok).toBe(false)
      expect(result.errors.join('\n')).toContain(message)
    }

    const outside = await validateLcov({
      reportPath: path.join('..', 'lcov.info'),
      root,
    })
    expect(outside.ok).toBe(false)
    expect(outside.errors.join('\n')).toContain('fuera de la raíz del proyecto')
  })

  it('rechaza DA fuera del archivo, duplicados y registros mal formados', async () => {
    const outOfRange = await validate(
      report(record('src/example.js', { da: ['DA:99,1'] })),
    )
    expect(outOfRange.ok).toBe(false)
    expect(outOfRange.errors.join('\n')).toContain('excede las')

    const duplicate = await validate(
      report(record('src/example.js', { da: ['DA:1,1', 'DA:1,0'] })),
    )
    expect(duplicate.ok).toBe(false)
    expect(duplicate.errors.join('\n')).toContain('DA duplicado')

    const malformed = await validate(
      'TN:\nSF:src/example.js\nDA:1\nBRDA:1,0,0,x\nend_of_record\n',
    )
    expect(malformed.ok).toBe(false)
    expect(malformed.errors.join('\n')).toContain('Registro DA inválido')
    expect(malformed.errors.join('\n')).toContain('conteo inválido')

    const unterminated = await validate('TN:\nSF:src/example.js\nDA:1,1\n')
    expect(unterminated.ok).toBe(false)
    expect(unterminated.errors.join('\n')).toContain('no termina con end_of_record')
  })

  it('rechaza raíces inválidas, reportes que no son archivo y contenido vacío', async () => {
    const missingRoot = await validateLcov({
      reportPath: 'coverage/lcov.info',
      root: path.join(root, 'missing-root'),
    })
    expect(missingRoot.ok).toBe(false)
    expect(missingRoot.errors.join('\n')).toContain('No existe la raíz')

    const rootFile = path.join(root, 'root.txt')
    await writeFile(rootFile, 'no es un directorio')
    const notDirectory = await validateLcov({
      reportPath: 'coverage/lcov.info',
      root: rootFile,
    })
    expect(notDirectory.ok).toBe(false)
    expect(notDirectory.errors.join('\n')).toContain('no es un directorio')

    await mkdir(path.join(root, 'coverage', 'lcov.info'), { recursive: true })
    const reportDirectory = await validateLcov({
      reportPath: path.join('coverage', 'lcov.info'),
      root,
    })
    expect(reportDirectory.ok).toBe(false)
    expect(reportDirectory.errors.join('\n')).toContain('no es un archivo')

    await rm(path.join(root, 'coverage', 'lcov.info'), {
      recursive: true,
      force: true,
    })
    const whitespace = await validate('  \n\t\n')
    expect(whitespace.ok).toBe(false)
    expect(whitespace.errors.join('\n')).toContain('no contiene datos')
  })

  it('rechaza SF duplicados, SF sin cierre y registros sin SF', async () => {
    const duplicate = await validate(
      report(record('src/example.js'), record('src/example.js')),
    )
    expect(duplicate.ok).toBe(false)
    expect(duplicate.errors.join('\n')).toContain('SF duplicado')

    const unterminatedByNextSf = await validate(
      [
        'TN:',
        'SF:src/example.js',
        'DA:1,1',
        'BRDA:1,0,0,1',
        'SF:server.mjs',
        'DA:1,1',
        'BRDA:1,0,0,1',
        'end_of_record',
        '',
      ].join('\n'),
    )
    expect(unterminatedByNextSf.ok).toBe(false)
    expect(unterminatedByNextSf.errors.join('\n')).toContain(
      'no termina con end_of_record',
    )

    const recordsWithoutSf = await validate(
      'TN:\nDA:0,1\nBRDA:0,0,0,1\nend_of_record\n',
    )
    expect(recordsWithoutSf.ok).toBe(false)
    expect(recordsWithoutSf.errors.join('\n')).toContain('DA sin un SF previo')
    expect(recordsWithoutSf.errors.join('\n')).toContain(
      'BRDA sin un SF previo',
    )
  })

  it('rechaza líneas DA/BRDA inválidas y ramas fuera del archivo', async () => {
    const zeroDa = await validate(
      report(record('src/example.js', { da: ['DA:0,1'] })),
    )
    expect(zeroDa.ok).toBe(false)
    expect(zeroDa.errors.join('\n')).toContain('DA con línea inválida')

    const malformedBrda = await validate(
      report(record('src/example.js', { brda: ['BRDA:1,0'] })),
    )
    expect(malformedBrda.ok).toBe(false)
    expect(malformedBrda.errors.join('\n')).toContain('BRDA inválido')

    const zeroBrda = await validate(
      report(record('src/example.js', { brda: ['BRDA:0,0,0,1'] })),
    )
    expect(zeroBrda.ok).toBe(false)
    expect(zeroBrda.errors.join('\n')).toContain('BRDA con línea inválida')

    const branchOutOfRange = await validate(
      report(record('src/example.js', { brda: ['BRDA:99,0,0,1'] })),
    )
    expect(branchOutOfRange.ok).toBe(false)
    expect(branchOutOfRange.errors.join('\n')).toContain('BRDA:99 excede')
  })

  it('rechaza requisitos con rutas no relativas o inseguras', async () => {
    const result = await validate(report(record()), {
      requireFiles: ['../fuera.mjs'],
      requirePrefixes: ['C:\\fuera'],
    })
    expect(result.ok).toBe(false)
    expect(result.errors.join('\n')).toContain('ruta requerida no es relativa')
    expect(result.errors.join('\n')).toContain('prefijo requerido no es relativo')
  })

  it('rechaza un reporte más antiguo que la ventana permitida', async () => {
    const reportPath = await writeReport(report(record()))
    const old = new Date(Date.now() - 10 * 60_000)
    await utimes(reportPath, old, old)

    const result = await validateLcov({
      reportPath,
      root,
      maxAgeMinutes: 5,
    })
    expect(result.ok).toBe(false)
    expect(result.errors.join('\n')).toContain('podría ser antiguo')
  })
})

describe('parseArgs y main', () => {
  it('parsea opciones repetibles y rechaza valores inválidos', () => {
    const options = parseArgs([
      'coverage/lcov.info',
      '--root',
      '.',
      '--max-age-minutes',
      '15',
      '--require',
      'server.mjs',
      '--require-prefix',
      'src/',
    ])
    expect(options.maxAgeMinutes).toBe(15)
    expect(options.requireFiles).toEqual(['server.mjs'])
    expect(options.requirePrefixes).toEqual(['src/'])

    expect(() => parseArgs(['--root'])).toThrow('Falta el valor')
    expect(() => parseArgs(['--unknown'])).toThrow('Opción desconocida')
    expect(() => parseArgs(['--max-age-minutes', '-1'])).toThrow(
      'número no negativo',
    )
    expect(() => parseArgs(['uno', 'dos'])).toThrow('Argumento inesperado')
  })

  it('main devuelve 0 con ayuda o reporte válido, 1 con reporte inválido y 2 con opciones inválidas', async () => {
    const log = vi.fn()
    const error = vi.fn()
    const io = { log, error }

    await expect(main(['--help'], io)).resolves.toBe(0)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Uso:'))

    const reportPath = await writeReport(report(record()))
    await expect(main([reportPath, '--root', root], io)).resolves.toBe(0)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('LCOV válido'))

    const invalidPath = await writeReport('TN:\n', path.join('coverage', 'bad.info'))
    await expect(main([invalidPath, '--root', root], io)).resolves.toBe(1)
    expect(error).toHaveBeenCalledWith(
      'La validación del reporte LCOV falló:',
    )

    await expect(main(['--max-age-minutes', 'nope'], io)).resolves.toBe(2)
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('--max-age-minutes'),
    )
  })
})
