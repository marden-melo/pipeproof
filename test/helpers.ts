import assert from 'node:assert/strict'
import { spawn, type SpawnOptions } from 'node:child_process'
import { once } from 'node:events'
import { text } from 'node:stream/consumers'
import { fileURLToPath } from 'node:url'
import type { Finding, Report } from '../src/check.ts'

export const isWindows = process.platform === 'win32'
export const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url))
export const app = (name: string) => fileURLToPath(new URL(`apps/${name}.js`, import.meta.url))

export const env = {
  ...process.env,
  NODE_OPTIONS: undefined,
  NODE_TEST_CONTEXT: undefined,
  NO_COLOR: '1',
  FORCE_COLOR: undefined,
}

export function start(program: string, args: string[], options: SpawnOptions = {}) {
  const child = spawn(program, args, { env, stdio: ['ignore', 'pipe', 'pipe'], ...options })
  const ended = Promise.all([text(child.stdout!), text(child.stderr!), once(child, 'exit')])
  return { child, ended: ended.then(([stdout, stderr, [code]]) => ({ stdout, stderr, code })) }
}

/** Runs pipeproof with its options and a command. */
export const pipeproof = (options: string[], command: string[], more?: SpawnOptions) =>
  start(process.execPath, [cli, ...options, '--', ...command], more).ended

export async function reportOf(command: string[], options: string[] = []) {
  const { stdout, stderr, code } = await pipeproof(['--json', ...options], command)
  assert.match(stdout, /^\{/, stderr)
  const report = JSON.parse(stdout) as Report
  assert.equal(code, report.findings.length ? 1 : 0)
  return report
}

/** What was found when Node.js runs one of the small apps. */
export async function findingsOf(name: string, args: string[] = [], options?: string[]) {
  const { findings } = await reportOf([process.execPath, app(name), ...args], options)
  return findings
}

export const pick = <Key extends keyof Finding>(findings: Finding[], ...keys: Key[]) =>
  findings.map((finding) => keys.map((key) => finding[key]))
