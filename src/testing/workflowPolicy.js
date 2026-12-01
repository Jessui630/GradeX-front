import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { isScalar, parseAllDocuments, visit } from 'yaml'

const SHA_RE = /^[0-9a-f]{40}$/
const ACTION_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/
const ALLOWED_TRIGGERS = new Set(['push', 'pull_request', 'workflow_dispatch'])
const OIDC_JOBS = new Map([
  ['sonar.yml', new Set(['sonar'])],
  ['develop_gradex-front.yml', new Set(['deploy'])],
])
const SONAR_PROPERTIES_REQUIRED = [
  'sonar.javascript.lcov.reportPaths=coverage/lcov.info',
  'sonar.qualitygate.wait=true',
  'sonar.qualitygate.timeout=300',
]
const SONAR_PROPERTIES_FORBIDDEN = [
  /^sonar\.(sources|tests|test\.inclusions)=/m,
  /^sonar\.projectVersion=/m,
]

export class PolicyViolationError extends Error {
  constructor(violations) {
    super(violations.join('\n'))
    this.name = 'PolicyViolationError'
    this.violations = violations
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isInside(root, candidate) {
  const relative = path.relative(root, candidate)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function add(violations, file, message, job, step) {
  const location = [job && `job ${job}`, step && `step ${step}`].filter(Boolean).join(' / ')
  violations.push(`${file}${location ? ` [${location}]` : ''}: ${message}`)
}

function parseErrorText(error) {
  const position = error.linePos?.[0] ?? error.linePos?.start
  const suffix = position ? ` at line ${position.line}, column ${position.col}` : ''
  return `${error.message.split('\n')[0]}${suffix}`
}

export function parseWorkflowSource(source, file = '<memory>') {
  const documents = parseAllDocuments(source, {
    uniqueKeys: true,
    strict: true,
    prettyErrors: false,
    merge: false,
  })
  if (documents.length !== 1) {
    throw new PolicyViolationError([
      `${file}: se esperaba exactamente un documento YAML, se encontraron ${documents.length}`,
    ])
  }
  const document = documents[0]
  const errors = [...document.errors, ...document.warnings]
  if (errors.length > 0) {
    throw new PolicyViolationError(
      errors.map((error) => `${file}: ${parseErrorText(error)}`),
    )
  }

  const unsafe = []
  visit(document, {
    Alias() {
      unsafe.push('alias YAML')
    },
    Map(_, node) {
      if (node.anchor || node.tag) unsafe.push('ancla o tag YAML en un mapa')
      if (node.items.some((pair) => isScalar(pair.key) && pair.key.value === '<<')) {
        unsafe.push('merge key YAML')
      }
    },
    Scalar(_, node) {
      if (node.anchor || node.tag) unsafe.push('ancla o tag YAML en un escalar')
    },
    Seq(_, node) {
      if (node.anchor || node.tag) unsafe.push('ancla o tag YAML en una secuencia')
    },
  })
  if (unsafe.length > 0) {
    throw new PolicyViolationError(
      [...new Set(unsafe)].map((message) => `${file}: ${message} no permitido en workflows`),
    )
  }

  const data = document.toJS({ maxAliasCount: 100 })
  if (!isPlainObject(data)) {
    throw new PolicyViolationError([`${file}: la raíz del workflow debe ser un mapa`])
  }
  return data
}

function validateUses(reference, context, violations, job, step) {
  if (typeof reference !== 'string' || reference.trim() === '') {
    add(violations, context.file, 'uses debe ser una referencia no vacía', job, step)
    return
  }
  if (reference.startsWith('docker://')) {
    add(violations, context.file, `referencia Docker no permitida: ${reference}`, job, step)
    return
  }
  if (reference.startsWith('./')) {
    const target = path.resolve(context.root, reference)
    if (!isInside(context.root, target)) {
      add(violations, context.file, `referencia local fuera del repositorio: ${reference}`, job, step)
      return
    }
    if (!existsSync(target)) {
      add(violations, context.file, `referencia local inexistente: ${reference}`, job, step)
      return
    }
    if (statSync(target).isDirectory()) {
      const actionFile = ['action.yml', 'action.yaml']
        .map((name) => path.join(target, name))
        .some((file) => existsSync(file))
      if (!actionFile) {
        add(violations, context.file, `acción local sin action.yml/yaml: ${reference}`, job, step)
      }
    }
    return
  }

  const separator = reference.lastIndexOf('@')
  if (separator <= 0 || separator === reference.length - 1) {
    add(violations, context.file, `acción externa sin SHA completo: ${reference}`, job, step)
    return
  }
  const action = reference.slice(0, separator)
  const revision = reference.slice(separator + 1)
  if (!ACTION_RE.test(action)) {
    add(violations, context.file, `referencia de acción inválida: ${reference}`, job, step)
  }
  if (!SHA_RE.test(revision)) {
    add(violations, context.file, `acción externa no fijada por SHA de 40 hex: ${reference}`, job, step)
  }
}

function validatePermissions(permissions, context, violations, job) {
  if (permissions === undefined) {
    add(violations, context.file, 'faltan permisos explícitos', job)
    return
  }
  if (permissions === 'write-all') {
    add(violations, context.file, 'write-all no permitido', job)
    return
  }
  if (!isPlainObject(permissions)) {
    add(violations, context.file, 'permissions debe ser un mapa explícito', job)
    return
  }
  if (permissions.contents !== 'read') {
    add(violations, context.file, 'contents: read es obligatorio', job)
  }
  for (const [scope, value] of Object.entries(permissions)) {
    if (value !== 'read' && value !== 'none') {
      if (scope === 'id-token' && value === 'write' && OIDC_JOBS.get(context.file)?.has(job)) {
        continue
      }
      add(violations, context.file, `permiso no permitido ${scope}: ${value}`, job)
    }
  }
}

function scanRun(run, context, violations, job, step) {
  if (typeof run !== 'string') {
    add(violations, context.file, 'run debe ser texto', job, step)
    return
  }
  for (const rawLine of run.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '' || line.startsWith('#')) continue
    if (/\bnpm\s+ci\b/.test(line)) {
      if (!line.includes('--ignore-scripts') || line.includes('--ignore-scripts=false')) {
        add(violations, context.file, 'npm ci debe usar --ignore-scripts', job, step)
      }
    }
    if (/\bnpm\s+(install|rebuild)\b/.test(line)) {
      add(violations, context.file, 'npm install/rebuild no está permitido', job, step)
    }
    if (/\bnpm\s+audit\b/.test(line) && /\|\|\s*(true|:|exit\s+0)/.test(line)) {
      add(violations, context.file, 'npm audit no puede ocultar su fallo', job, step)
    }
  }
}

function validateTriggers(data, context, violations) {
  const triggers = typeof data.on === 'string'
    ? [data.on]
    : Array.isArray(data.on)
      ? data.on
      : isPlainObject(data.on)
        ? Object.keys(data.on)
        : []
  if (triggers.length === 0) {
    add(violations, context.file, 'falta el bloque on')
    return
  }
  for (const trigger of triggers) {
    if (!ALLOWED_TRIGGERS.has(trigger)) {
      add(violations, context.file, `trigger no permitido: ${trigger}`)
    }
  }
}

function validateSonar(data, context, violations) {
  const triggers = isPlainObject(data.on) ? Object.keys(data.on) : []
  if (triggers.length !== 1 || triggers[0] !== 'workflow_dispatch') {
    add(violations, context.file, 'sonar.yml solo puede usar workflow_dispatch')
  }
  const dispatch = isPlainObject(data.on) ? data.on.workflow_dispatch : null
  const input = dispatch?.inputs?.automatic_analysis_disabled
  if (!isPlainObject(input) || input.required !== true || input.type !== 'boolean' || input.default !== false) {
    add(violations, context.file, 'input automatic_analysis_disabled debe ser booleano, obligatorio y default false')
  }

  const guardJob = data.jobs?.guard
  const sonarJob = data.jobs?.sonar
  if (!isPlainObject(guardJob) || !isPlainObject(sonarJob)) {
    add(violations, context.file, 'faltan los jobs guard o sonar')
    return
  }
  const needs = Array.isArray(sonarJob.needs) ? sonarJob.needs : [sonarJob.needs]
  if (!needs.includes('guard')) {
    add(violations, context.file, 'sonar debe depender de guard', 'sonar')
  }
  validatePermissions(sonarJob.permissions, context, violations, 'sonar')
  if (sonarJob.permissions?.['id-token'] !== 'write') {
    add(violations, context.file, 'sonar requiere id-token: write', 'sonar')
  }

  const guardSteps = Array.isArray(guardJob.steps) ? guardJob.steps : []
  const guard = guardSteps.find((step) => typeof step.run === 'string' &&
    step.run.includes('WORKFLOW_EVENT') && step.run.includes('WORKFLOW_REF') &&
    step.run.includes('AUTOMATIC_ANALYSIS_DISABLED'))
  if (!guard || !guard.run.includes('refs/heads/develop') ||
      !guard.run.includes('workflow_dispatch') ||
      !guard.run.includes('!= "true"')) {
    add(violations, context.file, 'falta la guarda de evento, rama y confirmación de Sonar', 'guard')
  }

  const steps = Array.isArray(sonarJob.steps) ? sonarJob.steps : []

  const auth = steps.find((step) => typeof step.uses === 'string' &&
    step.uses.startsWith('SonarSource/sonarqube-auth-action@'))
  if (!auth || String(auth.with?.['export-env']) !== 'false') {
    add(violations, context.file, 'autenticación Sonar OIDC con export-env false es obligatoria', 'sonar')
  }
  const scan = steps.find((step) => typeof step.uses === 'string' &&
    step.uses.startsWith('SonarSource/sonarqube-scan-action@'))
  if (!scan) add(violations, context.file, 'falta el scanner Sonar fijado por SHA', 'sonar')
  if (steps.some((step) => step['continue-on-error'] === true)) {
    add(violations, context.file, 'continue-on-error no permitido en Sonar', 'sonar')
  }
}

function validateMainOnly(data, context, violations) {
  const deploy = data.jobs?.deploy
  if (!isPlainObject(deploy)) {
    add(violations, context.file, 'falta el job deploy')
    return
  }
  const condition = typeof deploy.if === 'string' ? deploy.if : ''
  for (const required of [
    "github.ref == 'refs/heads/main'",
    "github.event_name == 'workflow_dispatch'",
    "inputs.confirm == 'DEPLOY'",
  ]) {
    if (!condition.includes(required)) {
      add(violations, context.file, `deploy debe conservar la condición ${required}`, 'deploy')
    }
  }
  if (deploy.environment !== 'production') {
    add(violations, context.file, 'deploy requiere environment production', 'deploy')
  }
  if (!Array.isArray(deploy.needs) ? deploy.needs !== 'build' : !deploy.needs.includes('build')) {
    add(violations, context.file, 'deploy debe depender de build', 'deploy')
  }

  const steps = Array.isArray(deploy.steps) ? deploy.steps : []
  if (!steps.some((step) => typeof step.run === 'string' &&
    step.run.includes('scripts/assert-main-publication.sh'))) {
    add(violations, context.file, 'deploy requiere assert-main-publication.sh', 'deploy')
  }
  const download = steps.find((step) => typeof step.uses === 'string' &&
    step.uses.startsWith('actions/download-artifact@'))
  if (!download || !String(download.with?.['run-id'] ?? '').includes('github.run_id') ||
      !download.with?.['github-token']) {
    add(violations, context.file, 'deploy debe descargar el artefacto por run-id y token', 'deploy')
  }
  if (download?.with?.['digest-mismatch'] && download.with['digest-mismatch'] !== 'error') {
    add(violations, context.file, 'download-artifact debe usar digest-mismatch: error', 'deploy')
  }
  for (const action of ['azure/login@', 'azure/webapps-deploy@']) {
    const step = steps.find((item) => typeof item.uses === 'string' && item.uses.startsWith(action))
    if (!step) add(violations, context.file, `falta ${action} en deploy`, 'deploy')
  }

  const production = data.jobs?.build?.steps?.find((step) => step.id === 'production')
  if (!production || typeof production.if !== 'string' ||
      !production.if.includes("github.ref == 'refs/heads/main'") ||
      !production.if.includes("github.event_name == 'workflow_dispatch'") ||
      !production.if.includes("inputs.confirm == 'DEPLOY'")) {
    add(violations, context.file, 'el paquete productivo debe exigir main, dispatch y DEPLOY', 'build')
  }
}

export function validateWorkflowData(data, context) {
  const violations = []
  const { file } = context
  if (!isPlainObject(data.jobs) || Object.keys(data.jobs).length === 0) {
    add(violations, file, 'jobs debe ser un mapa no vacío')
    return violations
  }
  validateTriggers(data, context, violations)
  validatePermissions(data.permissions, context, violations, null)

  for (const [jobName, job] of Object.entries(data.jobs)) {
    if (!isPlainObject(job)) {
      add(violations, file, 'el job debe ser un mapa', jobName)
      continue
    }
    const jobPermissions = job.permissions
    if (jobPermissions !== undefined) {
      validatePermissions(jobPermissions, context, violations, jobName)
    } else if (data.permissions?.contents !== 'read') {
      add(violations, file, 'el job no hereda contents: read', jobName)
    }
    if (job.environment !== undefined && job.environment !== 'production') {
      add(violations, file, `environment no permitido: ${job.environment}`, jobName)
    }
    if (job.environment === 'production' && (file !== 'develop_gradex-front.yml' || jobName !== 'deploy')) {
      add(violations, file, 'environment production solo se permite en deploy', jobName)
    }
    if (job['continue-on-error'] === true) {
      add(violations, file, 'continue-on-error no permitido', jobName)
    }
    if (job.uses !== undefined) {
      validateUses(job.uses, context, violations, jobName)
      if (job.steps !== undefined) {
        add(violations, file, 'un job reutilizable no puede declarar steps', jobName)
      }
      continue
    }
    if (typeof job['runs-on'] !== 'string' || job['runs-on'] === '') {
      add(violations, file, 'runs-on es obligatorio', jobName)
    }
    if (!Array.isArray(job.steps) || job.steps.length === 0) {
      add(violations, file, 'steps debe ser una lista no vacía', jobName)
      continue
    }
    for (const [index, step] of job.steps.entries()) {
      const stepName = step?.name ?? `#${index + 1}`
      if (!isPlainObject(step)) {
        add(violations, file, 'el step debe ser un mapa', jobName, stepName)
        continue
      }
      if (step['continue-on-error'] === true) {
        add(violations, file, 'continue-on-error no permitido', jobName, stepName)
      }
      if (step.uses !== undefined) validateUses(step.uses, context, violations, jobName, stepName)
      if (step.run !== undefined) scanRun(step.run, context, violations, jobName, stepName)
      if (step.uses === undefined && step.run === undefined) {
        add(violations, file, 'el step debe declarar uses o run', jobName, stepName)
      }
    }
  }

  if (['build.yml', 'develop_gradex-front.yml'].includes(file)) {
    const runs = Object.values(data.jobs).flatMap((job) =>
      Array.isArray(job.steps) ? job.steps.map((step) => step.run).filter(Boolean) : [])
    const hasFullAudit = runs.some((run) =>
      run.split(/\r?\n/).some((line) => line.trim() === 'npm audit'))
    if (!hasFullAudit) add(violations, file, 'falta el gate npm audit completo')
  }
  if (file === 'sonar.yml') validateSonar(data, context, violations)
  if (file === 'develop_gradex-front.yml') validateMainOnly(data, context, violations)
  return violations
}

export function validateSonarProperties(root) {
  const file = path.join(root, 'sonar-project.properties')
  if (!existsSync(file)) return ['sonar-project.properties: archivo inexistente']
  const text = readFileSync(file, 'utf8')
  const violations = []
  for (const required of SONAR_PROPERTIES_REQUIRED) {
    if (!text.split(/\r?\n/).includes(required)) {
      violations.push(`sonar-project.properties: falta ${required}`)
    }
  }
  if (!/^sonar\.coverage\.exclusions=.*src\/\*\*\/\*\.test\.js/m.test(text)) {
    violations.push('sonar-project.properties: faltan exclusiones de cobertura de tests')
  }
  for (const forbidden of SONAR_PROPERTIES_FORBIDDEN) {
    if (forbidden.test(text)) violations.push('sonar-project.properties: propiedad no permitida')
  }
  return violations
}

function localWorkflowTarget(reference, root) {
  if (typeof reference !== 'string' || !reference.startsWith('./')) return null
  const target = path.resolve(root, reference)
  if (!isInside(root, target) || !existsSync(target) || !statSync(target).isFile()) return null
  return target
}

function detectLocalCycles(parsed, root) {
  const graph = new Map()
  for (const [file, data] of parsed) {
    const edges = []
    for (const job of Object.values(data.jobs ?? {})) {
      const target = localWorkflowTarget(job?.uses, root)
      if (target) edges.push(target)
    }
    graph.set(path.resolve(root, file), edges)
  }
  const visiting = new Set()
  const visited = new Set()
  const violations = []
  function visitNode(node, trail) {
    if (visiting.has(node)) {
      violations.push(`ciclo de workflows locales: ${[...trail, node].join(' -> ')}`)
      return
    }
    if (visited.has(node)) return
    visiting.add(node)
    for (const next of graph.get(node) ?? []) visitNode(next, [...trail, node])
    visiting.delete(node)
    visited.add(node)
  }
  for (const node of graph.keys()) visitNode(node, [])
  return violations
}

export function validateRepository(root = process.cwd()) {
  const workflowsDir = path.join(root, '.github', 'workflows')
  if (!existsSync(workflowsDir)) return ['no existe .github/workflows']
  const files = readdirSync(workflowsDir)
    .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
    .sort()
  const violations = []
  const parsed = new Map()
  for (const name of files) {
    const relative = path.join('.github', 'workflows', name)
    try {
      const data = parseWorkflowSource(readFileSync(path.join(workflowsDir, name), 'utf8'), relative)
      parsed.set(relative, data)
      violations.push(...validateWorkflowData(data, { file: name, root }))
    } catch (error) {
      if (error instanceof PolicyViolationError) violations.push(...error.violations)
      else violations.push(`${relative}: ${error.message}`)
    }
  }
  violations.push(...detectLocalCycles(parsed, root))
  violations.push(...validateSonarProperties(root))
  return violations
}

export function assertRepositoryPolicies(root = process.cwd()) {
  const violations = validateRepository(root)
  if (violations.length > 0) throw new PolicyViolationError(violations)
  return { ok: true }
}
