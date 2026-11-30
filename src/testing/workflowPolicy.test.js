import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const workflowsDir = path.join(process.cwd(), '.github', 'workflows')
const workflowFiles = readdirSync(workflowsDir)
  .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
  .map((name) => ({
    name,
    source: readFileSync(path.join(workflowsDir, name), 'utf8'),
  }))

function lines(source) {
  return source.split(/\r?\n/)
}

function actionReferences(source) {
  return lines(source)
    .map((line) => /^\s*uses:\s*([^\s#]+)/.exec(line)?.[1])
    .filter(Boolean)
}

describe('Política de cadena de suministro CI/CD', () => {
  it('fija todas las acciones externas mediante SHA completo', () => {
    const mutable = []
    for (const workflow of workflowFiles) {
      for (const reference of actionReferences(workflow.source)) {
        if (reference.startsWith('./') || reference.startsWith('docker://')) continue
        const [action, ref] = reference.split('@')
        if (!action || !/^[0-9a-f]{40}$/.test(ref ?? '')) {
          mutable.push(`${workflow.name}: ${reference}`)
        }
      }
    }
    expect(mutable).toEqual([])
  })

  it('no ejecuta instalaciones npm sin --ignore-scripts', () => {
    const insecure = []
    for (const workflow of workflowFiles) {
      for (const line of lines(workflow.source)) {
        if (/^\s*#/.test(line)) continue
        if (/\bnpm\s+(ci|install|rebuild)\b/.test(line) && !line.includes('--ignore-scripts')) {
          insecure.push(`${workflow.name}: ${line.trim()}`)
        }
      }
    }
    expect(insecure).toEqual([])
  })

  it('conserva el contrato OIDC y de Quality Gate de Sonar', () => {
    const sonar = workflowFiles.find((workflow) => workflow.name === 'sonar.yml').source
    expect(sonar).toContain('workflow_dispatch:')
    expect(sonar).toContain('automatic_analysis_disabled:')
    expect(sonar).toContain('type: boolean')
    expect(sonar).toContain("default: false")
    expect(sonar).toContain('id-token: write')
    expect(sonar).toContain('contents: read')
    expect(sonar).toContain("export-env: 'false'")
    expect(sonar).toContain('refs/heads/develop')
    expect(sonar).toContain('workflow_dispatch')
    expect(sonar).toContain('automatic_analysis_disabled')
    expect(sonar).not.toContain('continue-on-error')

    const properties = readFileSync(
      path.join(process.cwd(), 'sonar-project.properties'),
      'utf8',
    )
    expect(properties).toContain('sonar.qualitygate.wait=true')
    expect(properties).toContain('sonar.qualitygate.timeout=300')
    expect(properties).toContain('sonar.coverage.exclusions=src/**/*.test.js')
    expect(properties).not.toMatch(/^sonar\.(sources|tests|test\.inclusions)=/m)
  })

  it('mantiene la publicación exclusivamente desde main con confirmación DEPLOY', () => {
    const workflow = workflowFiles.find(
      (item) => item.name === 'develop_gradex-front.yml',
    ).source
    expect(workflow).toContain("github.ref == 'refs/heads/main'")
    expect(workflow).toContain("github.event_name == 'workflow_dispatch'")
    expect(workflow).toContain("inputs.confirm == 'DEPLOY'")
    expect(workflow).toContain('environment: production')
    expect(workflow).toContain('scripts/assert-main-publication.sh')
    expect(workflow).toContain('run-id: ${{ github.run_id }}')
    expect(workflow).not.toContain('pull_request_target')
    expect(workflow).not.toContain('workflow_run')
  })
})
