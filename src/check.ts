import type { Note } from './evidence.ts'
import { isLibrary, placeOf } from './places.ts'
import type { Ending, Runner } from './run.ts'

/**
 * - `cut`: with a slow reader, a part of the output is lost
 * - `will-be-cut`: the same, as soon as the output doesn't fit in the pipe
 * - `code`: all arrives, but the command ends with another exit code
 * - `closed`: the command crashes when the reader leaves before the end
 * - `stuck`: the command never ends
 */
export type Problem = 'cut' | 'will-be-cut' | 'code' | 'closed' | 'stuck'

export interface Finding {
  problem: Problem
  /** How many bytes got to the reader. */
  received: number | null
  /** The exit code that the reader's side would see. */
  exitCode: number
  /** What ended the process before it had written all, when it is of Node.js. */
  by: Note['by'] | null
  /** Where that was called. */
  place: string | null
  /** The line of the project that led there. */
  from: string | null
  /** What the command said about it. */
  message: string | null
}

export interface Report {
  command: string[]
  /** What the command prints and how it ends when the output goes to a file. */
  bytes: number
  exitCode: number
  findings: Finding[]
}

/** The command can't be tested. */
export class NothingToTest extends Error {}

const CLOSED = /^.*(?:\bEPIPE\b|broken ?pipe).*$/im

export async function check(
  command: readonly string[],
  runner: Runner,
  { onlyCut = false, folder = process.cwd() } = {},
): Promise<Report> {
  const first = await runner.toFile()
  assertTestable(first)
  const second = await runner.toFile()
  const usual = { size: first.size, ms: Math.max(first.ms, second.ms) }
  const report: Report = {
    command: [...command],
    bytes: first.size,
    exitCode: first.code,
    findings: [],
  }
  const add = (problem: Problem, { code }: Ending, more: Partial<Finding> = {}) => {
    report.findings.push({
      problem,
      received: null,
      exitCode: code,
      by: null,
      place: null,
      from: null,
      message: null,
      ...more,
    })
  }

  // Without this, a small output fits in the pipe and hides that nobody waits for the reader.
  const behind = await runner.toSlowReader(usual, { isFull: true })
  const isLost = ({ received, notes }: { received: number; notes: Note[] }) =>
    notes.length > 0 || received < leastExpected(first, second)
  if (behind.isLate) {
    add('stuck', behind, { received: behind.received })
  } else if (isLost(behind)) {
    const slow = await runner.toSlowReader(usual, { isFull: false })
    const [problem, run] = isLost(slow)
      ? (['cut', slow] as const)
      : (['will-be-cut', behind] as const)
    const note = run.notes[0] ?? behind.notes[0]
    add(problem, run, {
      received: run === slow ? slow.received : null,
      ...(note && { by: note.by, ...locate(note, folder) }),
    })
  } else if (behind.code !== first.code && first.code === second.code) {
    add('code', behind, { message: lastLine(behind.stderr) })
  }

  if (!onlyCut) {
    const closed = await runner.toNobody()
    if (closed.isLate) add('stuck', closed)
    else if (CLOSED.test(closed.stderr) && !CLOSED.test(first.stderr)) {
      add('closed', closed, { message: CLOSED.exec(closed.stderr)![0].trim() })
    }
  }
  return report
}

function assertTestable({ isLate, size, code, stderr }: Ending & { size: number }): void {
  if (isLate) {
    throw new NothingToTest(
      'the command did not end in time. Give it more with --timeout, in seconds, or test a ' +
        'command that ends.',
    )
  }
  if (size) return
  const said = lastLine(stderr)
  throw new NothingToTest(
    `the command printed nothing to stdout and ended with ${code}, so there is nothing to test.` +
      (said ? ` It said: ${said}` : ''),
  )
}

/**
 * The least that has to arrive. When the size changes at each run, as with a time or a duration in
 * the output, a small difference proves nothing.
 */
function leastExpected(first: { size: number }, second: { size: number }): number {
  return Math.min(first.size, second.size) - 10 * Math.abs(first.size - second.size)
}

/** Who ended the process, and the closest line of the project if that was a library. */
function locate({ frames }: Note, folder: string) {
  const [first, ...callers] = frames
  // With `node -e`, the first of all is a file that does not exist.
  const caller = callers.find(({ file }) => !isLibrary(file) && !file.startsWith('['))
  return {
    place: first ? placeOf(first, folder) : null,
    from: caller ? placeOf(caller, folder) : null,
  }
}

const lastLine = (text: string) => text.trim().split('\n').at(-1)?.trim() || null
