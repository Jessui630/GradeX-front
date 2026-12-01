// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

const workflowPath = path.resolve(
  process.cwd(),
  '.github',
  'workflows',
  'sonar.yml',
)
const propertiesPath = path.resolve(process.cwd(), 'sonar-project.properties')

function activeLines(content) {
  return content
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n')
}

describe('contrato del workflow manual de Sonar', () => {
  it('solo se dispara manualmente y no contiene despliegues', async () => {
    const workflow = activeLines(await readFile(workflowPath, 'utf8'))

    expect(workflow).toMatch(/^on:[ \t]*\r?\n {2}workflow_dispatch:/m)
    expect(workflow).not.toMatch(/^ {2}(push|pull_request):/m)
    expect(workflow).not.toMatch(/^ {2}deploy:/m)
    expect(workflow).not.toContain('continue-on-error')
    expect(workflow).toContain('contents: read')
  })

  it('falla de forma explícita fuera de develop o sin confirmación', async () => {
    const workflow = activeLines(await readFile(workflowPath, 'utf8'))

    expect(workflow).toContain('WORKFLOW_REF: ${{ github.ref }}')
    expect(workflow).toContain('WORKFLOW_EVENT: ${{ github.event_name }}')
    expect(workflow).toContain(
      'AUTOMATIC_ANALYSIS_DISABLED: ${{ inputs.automatic_analysis_disabled }}',
    )
    expect(workflow).toContain(
      'if [ "$WORKFLOW_REF" != "refs/heads/develop" ]',
    )
    expect(workflow).toContain(
      'if [ "$WORKFLOW_EVENT" != "workflow_dispatch" ]',
    )
    expect(workflow).toContain(
      'if [ "$AUTOMATIC_ANALYSIS_DISABLED" != "true" ]',
    )
    expect(workflow).not.toContain(
      'if: ${{ inputs.automatic_analysis_disabled }}',
    )
  })

  it('usa OIDC y expone el token temporal solo al scanner', async () => {
    const workflow = activeLines(await readFile(workflowPath, 'utf8'))

    expect(workflow).toContain('id-token: write')
    expect(workflow).toContain(
      'uses: SonarSource/sonarqube-auth-action@a0aa643acde4162396015b4f12536c1b9c4aab82',
    )
    expect(workflow).toContain("export-env: 'false'")
    expect(workflow).toContain('project-key: Jessui630_GradeX-front')
    expect(workflow).toContain(
      'SONAR_TOKEN: ${{ steps.sonar-auth.outputs.sonar-token }}',
    )
    expect(workflow).not.toContain('secrets.SONAR_TOKEN')
    expect(
      workflow
        .split(/\r?\n/)
        .filter((line) => line.trimStart().startsWith('SONAR_TOKEN:')),
    ).toHaveLength(1)
    expect(workflow).toContain('${{ steps.sonar-auth.outputs.organization }}')
  })

  it('valida el LCOV antes de autenticar y ejecutar el scanner', async () => {
    const workflow = activeLines(await readFile(workflowPath, 'utf8'))
    const removeCoverage = workflow.indexOf('rm -rf coverage')
    const runTests = workflow.indexOf('npm run test:coverage')
    const validateCoverage = workflow.indexOf(
      'node scripts/validate-lcov.mjs',
    )
    const authenticate = workflow.indexOf(
      'name: Authenticate to SonarQube Cloud with OIDC',
    )
    const scan = workflow.indexOf('name: SonarCloud scan')

    expect(removeCoverage).toBeGreaterThan(-1)
    expect(runTests).toBeGreaterThan(removeCoverage)
    expect(validateCoverage).toBeGreaterThan(runTests)
    expect(authenticate).toBeGreaterThan(validateCoverage)
    expect(scan).toBeGreaterThan(authenticate)
    expect(workflow).toContain('--max-age-minutes 30')
    expect(workflow).toContain('--require server.mjs')
    expect(workflow).toContain(
      '--require scripts/verify-production-build.mjs',
    )
    expect(workflow).toContain('--require-prefix src/')
    expect(workflow).toContain(
      "grep -Fq 'sonar.coverage.exclusions=' sonar-project.properties",
    )
    expect(workflow).toContain(
      "if grep -Eq '^sonar\\.(sources|tests|test\\.inclusions)='",
    )
  })

  it('mantiene el alcance, la importación LCOV y la espera del Quality Gate', async () => {
    const properties = await readFile(propertiesPath, 'utf8')

    expect(properties).toContain(
      'sonar.javascript.lcov.reportPaths=coverage/lcov.info',
    )
    expect(properties).toContain('sonar.qualitygate.wait=true')
    expect(properties).toContain('sonar.qualitygate.timeout=300')
    expect(properties).not.toContain('sonar.qualitygate.wait=false')
    expect(properties).toContain('sonar.projectKey=Jessui630_GradeX-front')
    expect(properties).toContain('sonar.organization=jessui630')
    expect(properties).not.toMatch(/^sonar\.sources=/m)
    expect(properties).not.toMatch(/^sonar\.tests=/m)
    expect(properties).not.toMatch(/^sonar\.test\.inclusions=/m)
    expect(properties).toContain('sonar.coverage.exclusions=')
  })
})
