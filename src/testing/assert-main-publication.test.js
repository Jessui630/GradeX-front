// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

const bash =
  process.platform === 'win32' &&
  existsSync('C:\\Program Files\\Git\\bin\\bash.exe')
    ? 'C:\\Program Files\\Git\\bin\\bash.exe'
    : 'bash'
const scriptPath = path
  .resolve(process.cwd(), 'scripts', 'assert-main-publication.sh')
  .replaceAll('\\', '/')

let root
let mainSha
let otherSha

function git(args) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
  }).trim()
}

function runScript(environment) {
  const env = {
    ...process.env,
    GITHUB_REF: undefined,
    GITHUB_EVENT_NAME: undefined,
    PUBLICATION_SHA: undefined,
    GITHUB_SHA: undefined,
    ...environment,
  }
  for (const key of [
    'GITHUB_REF',
    'GITHUB_EVENT_NAME',
    'PUBLICATION_SHA',
    'GITHUB_SHA',
  ]) {
    if (env[key] === undefined) delete env[key]
  }

  try {
    return {
      code: 0,
      stdout: execFileSync(bash, [scriptPath], {
        cwd: root,
        env,
        encoding: 'utf8',
        stdio: 'pipe',
      }),
      stderr: '',
    }
  } catch (error) {
    return {
      code: error.status ?? 1,
      stdout: error.stdout?.toString() ?? '',
      stderr: error.stderr?.toString() ?? '',
    }
  }
}

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'gradex-publication-'))
  git(['init', '-q'])
  git(['config', 'user.email', 'test@example.com'])
  git(['config', 'user.name', 'GradeX Test'])
  await writeFile(path.join(root, 'README.md'), 'main\n')
  git(['add', 'README.md'])
  git(['commit', '-q', '-m', 'main'])
  mainSha = git(['rev-parse', 'HEAD'])
  git(['update-ref', 'refs/remotes/origin/main', mainSha])
  await writeFile(path.join(root, 'README.md'), 'main\nother\n')
  git(['add', 'README.md'])
  git(['commit', '-q', '-m', 'other'])
  otherSha = git(['rev-parse', 'HEAD'])
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('assert-main-publication.sh', () => {
  it('autoriza main con un commit ancestro de origin/main', () => {
    const result = runScript({
      GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      PUBLICATION_SHA: mainSha,
    })

    expect(result.code).toBe(0)
    expect(result.stdout).toContain('Publicación autorizada')
  })

  it('rechaza develop, release y feature', () => {
    for (const ref of [
      'refs/heads/develop',
      'refs/heads/release',
      'refs/heads/feature/otra',
    ]) {
      const result = runScript({
        GITHUB_REF: ref,
        GITHUB_EVENT_NAME: 'workflow_dispatch',
        PUBLICATION_SHA: mainSha,
      })
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('no es')
    }
  })

  it('rechaza SHA malformado, ausente o no ancestro de main', () => {
    const malformed = runScript({
      GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      PUBLICATION_SHA: 'no-es-un-sha',
    })
    expect(malformed.code).toBe(1)
    expect(malformed.stderr).toContain('SHA inválido')

    const missing = runScript({
      GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'workflow_dispatch',
    })
    expect(missing.code).toBe(1)
    expect(missing.stderr).toContain('SHA inválido')

    const notAncestor = runScript({
      GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      PUBLICATION_SHA: otherSha,
    })
    expect(notAncestor.code).toBe(1)
    expect(notAncestor.stderr).toContain('no pertenece a main')
  })

  it('rechaza eventos no autorizados y la ausencia de origin/main', () => {
    const event = runScript({
      GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'pull_request',
      PUBLICATION_SHA: mainSha,
    })
    expect(event.code).toBe(1)
    expect(event.stderr).toContain('Evento no autorizado')

    git(['update-ref', '-d', 'refs/remotes/origin/main'])
    const noOrigin = runScript({
      GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      PUBLICATION_SHA: mainSha,
    })
    expect(noOrigin.code).toBe(1)
    expect(noOrigin.stderr).toContain('No está disponible origin/main')
  })

  it('rechaza variables ausentes y tiene sintaxis Bash válida', () => {
    const missingRef = runScript({})
    expect(missingRef.code).toBe(1)
    expect(missingRef.stderr).toContain('no es')

    const syntax = execFileSync(bash, ['-n', scriptPath], {
      cwd: root,
      encoding: 'utf8',
      stdio: 'pipe',
    })
    expect(syntax).toBe('')
  })
})
