import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { build } from 'esbuild'
import { app, findingsOf, isWindows, pick, reportOf } from './helpers.ts'

const node = process.execPath

describe('check', { concurrency: 3, skip: isWindows }, () => {
  it('shows how much is cut, and the line that cuts it', async () => {
    const { bytes, exitCode, findings } = await reportOf([node, app('exit')], ['--only-cut'])
    assert.ok(bytes > 100_000)
    assert.equal(exitCode, 3)
    assert.deepEqual(pick(findings, 'problem', 'exitCode', 'by', 'place', 'from'), [
      ['cut', 3, 'process.exit', 'test/apps/exit.js:8', 'test/apps/exit.js:12'],
    ])
    const { received } = findings[0]!
    assert.ok(received! > 0 && received! < bytes, `${received} of ${bytes}`)
  })

  it('knows that a small output will be cut when it grows', async () => {
    const findings = await findingsOf('exit', ['1'])
    assert.deepEqual(pick(findings, 'problem', 'received', 'place'), [
      ['will-be-cut', null, 'test/apps/exit.js:8'],
    ])
  })

  it('says nothing of a process that ends by itself', async () => {
    assert.deepEqual(await findingsOf('waits', [], ['--only-cut']), [])
  })

  it('says nothing of a process.exit that waits for the output', async () => {
    assert.deepEqual(await findingsOf('waits', ['flush']), [])
  })

  it('compares outputs that change at each run', async () => {
    assert.deepEqual(await findingsOf('waits', ['end', `${Date.now()}`], ['--only-cut']), [])
    const findings = await findingsOf('exit', ['4000', 'changes'])
    assert.deepEqual(pick(findings, 'problem'), [['cut']])
  })

  it('trusts what the process knew when the size says nothing', async () => {
    const findings = await findingsOf('exit', ['2000', 'varies'])
    assert.deepEqual(pick(findings, 'problem', 'place'), [['cut', 'test/apps/exit.js:8']])
  })

  it('does not accuse what is printed to another process', async () => {
    assert.deepEqual(await findingsOf('parent'), [])
  })

  it('knows what the command always says', async () => {
    assert.deepEqual((await reportOf(['sh', '-c', 'echo Broken pipe >&2; echo a'])).findings, [])
  })

  it('sees an error that ends the process too soon', async () => {
    const findings = await findingsOf('error', [], ['--only-cut'])
    assert.deepEqual(pick(findings, 'problem', 'exitCode', 'by', 'place'), [
      ['cut', 1, 'error', null],
    ])
  })

  it('shows the line of the project when a library calls process.exit', async () => {
    const [finding] = await findingsOf('library')
    assert.match(finding!.place!, /node_modules\/commander\/lib\/command\.js:\d+$/)
    assert.equal(finding!.from, 'test/apps/library.js:5')
  })

  it('shows the line of the source when the command is bundled', async (t) => {
    // On macOS it is a link, and the source map has the path from the real one.
    const folder = mkdtempSync(join(realpathSync(tmpdir()), 'pipeproof-test-'))
    t.after(() => rmSync(folder, { recursive: true }))
    const outfile = join(folder, 'bundled.mjs')
    await build({
      entryPoints: [app('exit')],
      outfile,
      bundle: true,
      minify: true,
      sourcemap: true,
      platform: 'node',
      format: 'esm',
    })
    const { findings } = await reportOf([node, outfile])
    assert.deepEqual(pick(findings, 'place'), [['test/apps/exit.js:8']])
  })

  it('finds it through npm scripts and shells', async () => {
    const { findings } = await reportOf(['sh', '-c', `"${node}" "${app('exit')}"; exit 0`])
    assert.deepEqual(pick(findings, 'problem', 'exitCode', 'place'), [
      ['cut', 0, 'test/apps/exit.js:8'],
    ])
  })

  it('finds it without the line in what it can not look into', async () => {
    const command = ['env', '-u', 'NODE_OPTIONS', node, app('exit')]
    const { findings } = await reportOf(command)
    assert.deepEqual(pick(findings, 'problem', 'by', 'place'), [['cut', null, null]])
  })

  it('says nothing of programs that wait, in any language', async () => {
    const { bytes, findings } = await reportOf(['sh', '-c', 'head -c 3000000 /dev/zero'])
    assert.equal(bytes, 3_000_000)
    assert.deepEqual(findings, [])
  })

  it('does not wait for what the command leaves running', async () => {
    const startedAt = Date.now()
    const { findings } = await reportOf(['sh', '-c', 'sleep 30 & echo started'])
    assert.deepEqual(findings, [])
    assert.ok(Date.now() - startedAt < 20_000)
  })

  it('sees a crash when the reader leaves', async () => {
    const findings = await findingsOf('closed')
    assert.deepEqual(pick(findings, 'problem', 'message'), [['closed', 'Error: write EPIPE']])
    assert.deepEqual(await findingsOf('closed', ['handled']), [])
    assert.deepEqual(await findingsOf('closed', [], ['--only-cut']), [])
  })

  it('sees a command that goes on for ever when the reader leaves', async () => {
    const findings = await findingsOf('closed', ['stuck'], ['--timeout', '4'])
    assert.deepEqual(pick(findings, 'problem', 'received'), [['stuck', null]])
  })

  it('sees another exit code', async () => {
    const findings = await findingsOf('code', [], ['--only-cut'])
    assert.deepEqual(pick(findings, 'problem', 'exitCode', 'message'), [
      ['code', 5, 'the disk is full'],
    ])
  })
})
