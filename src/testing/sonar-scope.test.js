// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const propertiesPath = path.resolve(root, 'sonar-project.properties')

const TEST_ONLY_PATTERNS = new Set([
  'src/**/*.test.js',
  'src/**/*.test.jsx',
  'src/**/*.spec.js',
  'src/**/*.spec.jsx',
  'src/testing/**',
  'e2e/**',
  'server.test.js',
  'playwright.config.js',
])

function parseProperties(content) {
  const properties = new Map()
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const separator = line.indexOf('=')
    if (separator === -1) continue
    properties.set(
      line.slice(0, separator).trim(),
      line.slice(separator + 1).trim(),
    )
  }
  return properties
}

function escapeRegExp(value) {
  return value.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&')
}

function matchesPattern(file, pattern) {
  let source = '^'
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index]
    if (character === '*') {
      if (pattern[index + 1] === '*') {
        index += 1
        if (pattern[index + 1] === '/') {
          index += 1
          source += '(?:.*/)?'
        } else {
          source += '.*'
        }
      } else {
        source += '[^/]*'
      }
    } else if (character === '?') {
      source += '[^/]'
    } else {
      source += escapeRegExp(character)
    }
  }
  return new RegExp(`${source}$`).test(file)
}

function isTestOnly(file) {
  return (
    /(^|\/).*\.(test|spec)\.[cm]?[jt]sx?$/.test(file) ||
    file.startsWith('e2e/') ||
    file.startsWith('src/testing/') ||
    file === 'playwright.config.js'
  )
}

function validateScope(files, patterns) {
  const errors = []
  for (const pattern of patterns) {
    if (!TEST_ONLY_PATTERNS.has(pattern)) {
      errors.push(`Patrón no permitido para cobertura: ${pattern}`)
    }
  }

  for (const file of files) {
    const matched = patterns.some((pattern) => matchesPattern(file, pattern))
    if (matched && !isTestOnly(file)) {
      errors.push(`El patrón de cobertura afecta código productivo: ${file}`)
    }
  }

  for (const file of files.filter(isTestOnly)) {
    if (!patterns.some((pattern) => matchesPattern(file, pattern))) {
      errors.push(`Archivo de prueba sin exclusión de cobertura: ${file}`)
    }
  }

  return errors
}

function trackedFiles() {
  return execFileSync('git', ['ls-files'], {
    cwd: root,
    encoding: 'utf8',
  })
    .split(/\r?\n/)
    .filter(Boolean)
}

describe('Analysis Scope de SonarQube Cloud', () => {
  it('elimina las propiedades ignoradas y limita la cobertura a tests reales', async () => {
    const properties = parseProperties(
      await readFile(propertiesPath, 'utf8'),
    )
    const patterns = properties
      .get('sonar.coverage.exclusions')
      .split(',')
      .map((pattern) => pattern.trim())
      .filter(Boolean)

    expect(properties.has('sonar.sources')).toBe(false)
    expect(properties.has('sonar.tests')).toBe(false)
    expect(properties.has('sonar.test.inclusions')).toBe(false)
    expect(new Set(patterns)).toEqual(TEST_ONLY_PATTERNS)
    expect(validateScope(trackedFiles(), patterns)).toEqual([])
  })

  it('conserva el análisis estático de tests y scripts de validación', async () => {
    const properties = parseProperties(
      await readFile(propertiesPath, 'utf8'),
    )
    const fullExclusions = properties.get('sonar.exclusions')

    expect(fullExclusions).not.toContain('src/')
    expect(fullExclusions).not.toContain('server.mjs')
    expect(fullExclusions).not.toContain('scripts/')
    expect(fullExclusions).not.toContain('scripts/verify-production-build.mjs')
    expect(fullExclusions).not.toContain('scripts/validate-lcov.mjs')
    expect(properties.get('sonar.coverage.exclusions')).toContain(
      'src/testing/**',
    )
    expect(properties.get('sonar.coverage.exclusions')).toContain('e2e/**')
  })

  it('no excluye de cobertura archivos productivos concretos', async () => {
    const properties = parseProperties(
      await readFile(propertiesPath, 'utf8'),
    )
    const patterns = properties
      .get('sonar.coverage.exclusions')
      .split(',')
      .map((pattern) => pattern.trim())
      .filter(Boolean)
    const productionFiles = [
      'src/pages/ProfilePage.jsx',
      'src/App.jsx',
      'src/main.jsx',
      'src/sw.js',
      'server.mjs',
      'scripts/verify-production-build.mjs',
      'scripts/validate-lcov.mjs',
      'scripts/assert-main-publication.sh',
    ]

    for (const file of productionFiles) {
      expect(patterns.some((pattern) => matchesPattern(file, pattern))).toBe(false)
    }
  })

  it('rechaza patrones generales o dirigidos a código productivo', () => {
    const files = trackedFiles()
    const invalidPatterns = [
      'src/**',
      'src/pages/**',
      'src/**/*.js',
      'scripts/**',
      'server.mjs',
      'src/pages/ProfilePage.jsx',
    ]

    for (const pattern of invalidPatterns) {
      const errors = validateScope(files, [pattern])
      expect(errors.length).toBeGreaterThan(0)
      expect(errors.join('\n')).toMatch(
        /Patrón no permitido|afecta código productivo/,
      )
    }
  })
})
