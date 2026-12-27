import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { app, cli, env, isWindows, pipeproof, reportOf, start } from './helpers.ts'

const node = process.execPath

describe('command line', { concurrency: 3 }, () => {
  it('prints what it found', { skip: isWindows }, async () => {
    const { stdout, code } = await pipeproof([], [node, app('exit')])
    assert.match(
      stdout,
      /\n[\d,]+ bytes to a file, exit code 3\n\nThe output is cut when the reader is slow\n {2}[\d,]+ of [\d,]+ bytes arrived, and the exit code was 3\n {2}process\.exit at test\/apps\/exit\.js:8, called from test\/apps\/exit\.js:12\n$/,
    )
    assert.equal(code, 1)
  })

  it('says when all is well', { skip: isWindows }, async () => {
    const { stdout, code } = await pipeproof([], [node, app('waits'), 'flush'])
    assert.match(stdout, /\nAll of it arrives, however slow the reader is\.\n$/)
    assert.equal(code, 0)
  })

  it('passes its own test', { skip: isWindows }, async () => {
    for (const option of ['--help', '--version']) {
      assert.deepEqual((await reportOf([node, cli, option])).findings, [])
    }
  })

  it('gives a file to the command', { skip: isWindows }, async () => {
    assert.equal((await reportOf(['cat'], ['--input', app('exit')])).findings.length, 0)
    const { stderr, code } = await pipeproof(['--input', 'nope.txt'], ['cat'])
    assert.match(stderr, /nope\.txt/)
    assert.equal(code, 2)
  })

  it('never says that all is well when there was nothing to see', { skip: isWindows }, async () => {
    const { stderr, code } = await pipeproof([], ['sh', '-c', 'echo no such list >&2; exit 4'])
    assert.match(stderr, /printed nothing to stdout and ended with 4.* It said: no such list/)
    assert.equal(code, 2)
  })

  it('does not wait for ever', { skip: isWindows }, async () => {
    const { stderr, code } = await pipeproof(['--timeout', '0.5'], ['sleep', '60'])
    assert.match(stderr, /did not end in time/)
    assert.equal(code, 2)
  })

  it('leaves nothing behind when it is interrupted', { skip: isWindows }, async (t) => {
    const folder = mkdtempSync(join(tmpdir(), 'pipeproof-test-'))
    t.after(() => rmSync(folder, { recursive: true }))
    const file = join(folder, 'alive')
    const script = join(folder, 'app.cjs')
    writeFileSync(
      script,
      `setInterval(() => require('fs').writeFileSync(${JSON.stringify(file)}, ''), 20)`,
    )
    const { child, ended } = start(node, [cli, '--', 'sh', '-c', `"${node}" "${script}"; true`], {
      env: { ...env, TMPDIR: folder },
    })
    while (!existsSync(file)) await sleep(20)
    child.kill('SIGTERM')
    assert.equal((await ended).code, 143)
    await sleep(100)
    rmSync(file)
    await sleep(300)
    assert.deepEqual(readdirSync(folder), ['app.cjs'])
  })

  it('explains what is wrong with how it was called', async () => {
    for (const [options, command, message] of [
      [['--nope'], ['ls'], /--nope/],
      [['--timeout', 'soon'], ['ls'], /--timeout takes a number of seconds, not "soon"/],
      [[], [], /Say what to test/],
    ] as const) {
      const { stderr, code } = await pipeproof([...options], [...command])
      assert.match(stderr, message)
      assert.equal(code, 2)
    }
  })

  it('says that there is no such command', { skip: isWindows }, async () => {
    const { stderr, code } = await pipeproof([], ['there-is-no-such-command'])
    assert.match(stderr, /There is no command "there-is-no-such-command"/)
    assert.equal(code, 127)
  })

  it('says that Windows does not have this problem', { skip: !isWindows }, async () => {
    const { stderr, code } = await pipeproof([], [node, app('exit')])
    assert.match(stderr, /on Windows, Node\.js waits for the pipe/)
    assert.equal(code, 2)
    // If this ever fails, the message above is not true any more.
    const { stdout } = await start(node, [app('exit'), '40000']).ended
    assert.equal((JSON.parse(stdout) as unknown[]).length, 40_000)
  })
})
