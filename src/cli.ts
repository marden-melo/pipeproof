#!/usr/bin/env node
import { constants } from 'node:os'
import { parseArgs } from 'node:util'
import { check, NothingToTest } from './check.ts'
import { formatReport } from './format.ts'
import { CommandNotFound, endAll, Runner, type Command } from './run.ts'
import { version } from './version.ts'

const HELP = `
  Finds out if a command loses its output when it goes to another program.

  Usage
    pipeproof [options] -- <command>

  The command runs 4 or 5 times, so use one that can be repeated.

  Options
    --input <file>    what the command reads from stdin. It gets nothing without this
    --timeout <s>     how long each run can take, in seconds (default: 60)
    --only-cut        don't test a reader that leaves before the end, as "| head" does
    --json            print the report as JSON
    -h, --help        show this
    -v, --version     show the version

  Exit code: 0 when all of the output arrives, 1 when there is a problem, 2 when the command could
  not be tested.
`

const OPTIONS = {
  input: { type: 'string' },
  timeout: { type: 'string', default: '60' },
  'only-cut': { type: 'boolean' },
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const

class UsageError extends Error {}

const say = (message: string) => process.stderr.write(`pipeproof: ${message}\n`)

async function main(args: string[]): Promise<number> {
  const [own, [program, ...rest]] = split(args)
  const options = readOptions(own)
  if (options.help) return (console.log(HELP), 0)
  if (options.version) return (console.log(version), 0)
  if (!program) {
    throw new UsageError('Say what to test, as in: pipeproof -- node cli.js list --json')
  }
  const seconds = Number(options.timeout)
  // Node.js can't wait for longer than this.
  if (!(seconds > 0 && seconds <= 2_000_000)) {
    throw new UsageError(`--timeout takes a number of seconds, not "${options.timeout}".`)
  }
  if (process.platform === 'win32') {
    throw new NothingToTest(
      'on Windows, Node.js waits for the pipe at each write, so nothing is cut there. The same ' +
        'command can be cut on Linux and macOS: test it there, in WSL or in CI.',
    )
  }

  const command: Command = [program, ...rest]
  const runner = new Runner(command, { input: options.input, timeoutMs: seconds * 1000 })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.once(signal, () => {
      endAll()
      process.exit(128 + constants.signals[signal])
    })
  }
  const report = await check(command, runner, { onlyCut: options['only-cut'] })
  const color = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR
  console.log(options.json ? JSON.stringify(report, null, 2) : formatReport(report, { color }))
  return report.findings.length ? 1 : 0
}

/** Everything after `--`, or after the first word that is not an option, is the command. */
function split(args: string[]): [own: string[], command: string[]] {
  let index = 0
  while (index < args.length) {
    const word = args[index]!
    if (word === '--') return [args.slice(0, index), args.slice(index + 1)]
    if (!word.startsWith('-')) break
    const option = OPTIONS[word.slice(2) as keyof typeof OPTIONS]
    index += option?.type === 'string' ? 2 : 1
  }
  return [args.slice(0, index), args.slice(index)]
}

function readOptions(args: string[]) {
  try {
    return parseArgs({ args, options: OPTIONS }).values
  } catch (error) {
    throw new UsageError((error as Error).message)
  }
}

try {
  process.exitCode = await main(process.argv.slice(2))
} catch (error) {
  // The system refused something, such as the temporary folder or the file of --input.
  const isOfSystem = error instanceof Error && 'syscall' in error
  const isKnown = [UsageError, NothingToTest, CommandNotFound].some((kind) => error instanceof kind)
  if (!isKnown && !isOfSystem) throw error
  say((error as Error).message)
  if (error instanceof UsageError) console.error('See the options with: pipeproof --help')
  process.exitCode = error instanceof CommandNotFound ? 127 : 2
}
