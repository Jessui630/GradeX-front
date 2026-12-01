import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it } from 'vitest'
import {
  parseWorkflowSource,
  PolicyViolationError,
  validateRepository,
  validateSonarProperties,
  validateWorkflowData,
} from './workflowPolicy'

const root = process.cwd()
const tempRoots = []
const sha = '3d3c42e5aac5ba805825da76410c181273ba90b1'

function actual(file) {
  return readFileSync(path.join(root, '.github', 'workflows', file), 'utf8')
}

function makeRoot() {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'gradex-policy-'))
  tempRoots.push(directory)
  return directory
}

function validate(source, file = 'synthetic.yml', base = root) {
  const data = parseWorkflowSource(source, file)
  return validateWorkflowData(data, { file, root: base })
}

function expectViolation(source, pattern, file = 'synthetic.yml', base = root) {
  const violations = validate(source, file, base)
  expect(violations.join('\n')).toMatch(pattern)
}

const validWorkflow = `name: Synthetic
on:
  pull_request:
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - name: Checkout
        uses: actions/checkout@${sha}
      - name: Install
        run: npm ci --ignore-scripts
      - name: Audit
        run: npm audit
`

afterEach(() => {
  for (const directory of tempRoots.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('Política de cadena de suministro CI/CD', () => {
  it('fija todas las acciones externas mediante SHA completo', () => {
    expect(validateRepository(root)).toEqual([])
    expectViolation(
      validWorkflow.replace(`actions/checkout@${sha}`, 'actions/checkout@v4'),
      /SHA de 40 hex/,
    )
    expectViolation(
      validWorkflow.replace(`actions/checkout@${sha}`, 'actions/checkout@main'),
      /SHA de 40 hex/,
    )
    expectViolation(
      validWorkflow.replace(`actions/checkout@${sha}`, 'actions/checkout@3d3c42e5'),
      /SHA de 40 hex/,
    )
    expectViolation(
      validWorkflow.replace(`actions/checkout@${sha}`, 'actions/checkout'),
      /sin SHA completo/,
    )
    expectViolation(
      validWorkflow.replace(`      - name: Checkout\n        uses: actions/checkout@${sha}\n`, `      - uses: actions/checkout@v4\n`),
      /SHA de 40 hex/,
    )
  })

  it('no ejecuta instalaciones npm sin --ignore-scripts', () => {
    expect(validateRepository(root)).toEqual([])
    expectViolation(
      validWorkflow.replace('npm ci --ignore-scripts', 'npm ci'),
      /npm ci debe usar --ignore-scripts/,
    )
    expectViolation(
      validWorkflow.replace('npm ci --ignore-scripts', 'npm install'),
      /npm install\/rebuild/,
    )
    expectViolation(
      validWorkflow.replace('npm ci --ignore-scripts', 'npm rebuild'),
      /npm install\/rebuild/,
    )
    expectViolation(
      validWorkflow.replace('run: npm audit', 'run: npm audit || true'),
      /npm audit no puede ocultar/,
    )
    expectViolation(
      actual('build.yml').replace(/^(\s*)run: npm audit\r?$/m, '$1run: echo audit'),
      /falta el gate npm audit completo/,
      'build.yml',
    )
  })

  it('conserva el contrato OIDC y de Quality Gate de Sonar', () => {
    expect(validate(actual('sonar.yml'), 'sonar.yml')).toEqual([])
    expectViolation(
      actual('sonar.yml').replace('if [ "$WORKFLOW_REF" != "refs/heads/develop" ]; then', 'if false; then'),
      /falta la guarda/,
      'sonar.yml',
    )
    const directory = makeRoot()
    writeFileSync(
      path.join(directory, 'sonar-project.properties'),
      readFileSync(path.join(root, 'sonar-project.properties'), 'utf8')
        .replace('sonar.qualitygate.wait=true', 'sonar.qualitygate.wait=false'),
    )
    expect(validateSonarProperties(directory).join('\n')).toMatch(/falta sonar.qualitygate.wait=true/)
  })

  it('mantiene la publicación exclusivamente desde main con confirmación DEPLOY', () => {
    expect(validate(actual('develop_gradex-front.yml'), 'develop_gradex-front.yml')).toEqual([])
    expectViolation(
      actual('develop_gradex-front.yml').replaceAll(
        "github.ref == 'refs/heads/main'",
        "github.ref == 'refs/heads/develop'",
      ),
      /deploy debe conservar la condición/,
      'develop_gradex-front.yml',
    )
    expectViolation(
      actual('develop_gradex-front.yml').replaceAll(
        "inputs.confirm == 'DEPLOY'",
        "inputs.confirm == 'no'",
      ),
      /deploy debe conservar la condición/,
      'develop_gradex-front.yml',
    )
  })

  it('acepta acciones locales válidas y rechaza locales inexistentes', () => {
    const directory = makeRoot()
    mkdirSync(path.join(directory, '.github', 'actions', 'local'), { recursive: true })
    writeFileSync(
      path.join(directory, '.github', 'actions', 'local', 'action.yml'),
      'name: local\nruns:\n  using: composite\n  steps: []\n',
    )
    const localSource = validWorkflow.replace(
      `actions/checkout@${sha}`,
      './.github/actions/local',
    )
    expect(validate(localSource, 'synthetic.yml', directory)).toEqual([])
    expectViolation(localSource, /referencia local inexistente/, 'synthetic.yml', makeRoot())
  })

  it('valida workflows reutilizables remotos y locales', () => {
    const remote = `name: Reusable
on:
  pull_request:
permissions:
  contents: read
jobs:
  reuse:
    permissions:
      contents: read
    uses: owner/repo/.github/workflows/ci.yml@v1
`
    expectViolation(remote, /SHA de 40 hex/)
    const pinned = remote.replace('@v1', `@${sha}`)
    expect(validate(pinned)).toEqual([])
    const directory = makeRoot()
    mkdirSync(path.join(directory, '.github', 'workflows'), { recursive: true })
    writeFileSync(path.join(directory, '.github', 'workflows', 'reusable.yml'), 'name: local\non: workflow_dispatch\n')
    const local = pinned.replace('owner/repo/.github/workflows/ci.yml@' + sha, './.github/workflows/reusable.yml')
    expect(validate(local, 'synthetic.yml', directory)).toEqual([])
  })

  it('rechaza YAML inválido, duplicado, múltiple y estructuras desconocidas', () => {
    expect(() => parseWorkflowSource('on: [\n')).toThrow(PolicyViolationError)
    expect(() => parseWorkflowSource(`on: push\njobs:\n  a:\n    steps:\n      - uses: a@${sha}\n        uses: b@${sha}\n`))
      .toThrow(PolicyViolationError)
    expect(() => parseWorkflowSource('---\non: push\n---\non: pull_request\n'))
      .toThrow(PolicyViolationError)
    expectViolation('on: push\njobs: nope\n', /jobs debe ser un mapa/)
  })

  it('rechaza anclas, aliases, tags y referencias Docker', () => {
    expect(() => parseWorkflowSource('x: &a {runs-on: ubuntu-latest}\njobs:\n  a: *a\n'))
      .toThrow(PolicyViolationError)
    expect(() => parseWorkflowSource('on: !!str push\njobs: {}\n')).toThrow(PolicyViolationError)
    expectViolation(
      validWorkflow.replace(`actions/checkout@${sha}`, 'docker://alpine:3.20'),
      /Docker no permitida/,
    )
  })

  it('rechaza write-all e id-token fuera de los jobs OIDC autorizados', () => {
    expectViolation(
      validWorkflow.replace('permissions:\n  contents: read', 'permissions: write-all'),
      /write-all no permitido/,
    )
    expectViolation(
      validWorkflow.replace(
        'permissions:\n      contents: read',
        'permissions:\n      contents: read\n      id-token: write',
      ),
      /permiso no permitido id-token/,
    )
  })

  it('rechaza ciclos de workflows locales', () => {
    const directory = makeRoot()
    mkdirSync(path.join(directory, '.github', 'workflows'), { recursive: true })
    writeFileSync(path.join(directory, 'sonar-project.properties'), readFileSync(path.join(root, 'sonar-project.properties')))
    const template = (name, target) => `name: ${name}\non: workflow_dispatch\npermissions:\n  contents: read\njobs:\n  run:\n    permissions:\n      contents: read\n    uses: ./.github/workflows/${target}.yml\n`
    writeFileSync(path.join(directory, '.github', 'workflows', 'a.yml'), template('a', 'b'))
    writeFileSync(path.join(directory, '.github', 'workflows', 'b.yml'), template('b', 'a'))
    expect(validateRepository(directory).join('\n')).toMatch(/ciclo de workflows locales/)
  })
})
