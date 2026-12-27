import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import {
  closeSync,
  createReadStream,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { constants, tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { DIR_VARIABLE, type Note } from './evidence.ts'
import { withPreload } from './node-options.ts'
import { Pipe } from './pipe.ts'

export type Command = readonly [string, ...string[]]

export class CommandNotFound extends Error {}

export interface Ending {
  code: number
  stderr: string
  /** It was still running when its time was over, and was killed. */
  isLate: boolean
  ms: number
}

interface Options {
  /** A file to be the input of the command. */
  input?: string | undefined
  timeoutMs: number
}

const running = new Set<ChildProcess>()

/** Runs the same command many times, each time with something else at the end of its output. */
export class Runner {
  readonly #command: Command
  readonly #options: Options

  constructor(command: Command, options: Options) {
    this.#command = command
    this.#options = options
  }

  /** `command > file`, where nothing can be lost. */
  async toFile(): Promise<Ending & { size: number; hash: string }> {
    return inFolder(async (folder) => {
      const path = join(folder, 'stdout')
      const file = openSync(path, 'w', 0o600)
      const child = await this.#start(folder, file).finally(() => closeSync(file))
      const ending = await child.ended
      const hash = createHash('sha256')
      let size = 0
      for await (const chunk of createReadStream(path) as AsyncIterable<Buffer>) {
        size += chunk.length
        hash.update(chunk)
      }
      return { ...ending, size, hash: hash.digest('hex') }
    })
  }

  /** `command | reader`, with a reader that is slow and, if asked, has a lot to read before. */
  async toSlowReader(usual: { size: number; ms: number }, { isFull }: { isFull: boolean }) {
    return inFolder(async (folder) => {
      const path = join(folder, 'pipe')
      const pipe = await Pipe.create(path)
      try {
        if (isFull) pipe.fill(path)
        const child = await this.#start(folder, pipe.writer).finally(() => pipe.closeWriter())
        // By then, a command that doesn't wait for the reader has ended.
        await Promise.race([child.ended, sleep(usual.ms * 1.5 + 300)])
        const received = await pipe.drain({
          expected: usual.size,
          hasEnded: child.hasEnded,
          isLate: child.isLate,
        })
        const ending = await child.ended
        return { ...ending, received, notes: readNotes(folder) }
      } finally {
        pipe.closeReader()
      }
    })
  }

  /** `command | true`, with a reader that leaves before the end, as `head` does. */
  async toNobody(): Promise<Ending> {
    return inFolder(async (folder) => {
      const pipe = await Pipe.create(join(folder, 'pipe'))
      pipe.closeReader()
      const child = await this.#start(folder, pipe.writer).finally(() => pipe.closeWriter())
      return child.ended
    })
  }

  async #start(folder: string, stdout: number) {
    const { input, timeoutMs } = this.#options
    const [program, ...args] = this.#command
    const stdin = input === undefined ? 'ignore' : openSync(input, 'r')
    const startedAt = performance.now()
    const child = spawn(program, args, {
      // A group of its own, so that all that it starts can be ended together.
      detached: true,
      env: {
        ...process.env,
        NODE_OPTIONS: withPreload(process.env.NODE_OPTIONS),
        [DIR_VARIABLE]: folder,
      },
      stdio: [stdin, stdout, 'pipe'],
    })
    if (typeof stdin === 'number') closeSync(stdin)
    try {
      await once(child, 'spawn')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      throw new CommandNotFound(`There is no command "${program}".`, { cause: error })
    }
    running.add(child)
    let isLate = false
    const timer = setTimeout(() => {
      isLate = true
      endGroup(child)
    }, timeoutMs)
    const stderr: Buffer[] = []
    child.stderr!.on('data', (chunk: Buffer) => stderr.push(chunk))
    const ended = once(child, 'exit').then(async ([code, signal]): Promise<Ending> => {
      const ms = performance.now() - startedAt
      clearTimeout(timer)
      running.delete(child)
      // What it left running could keep this open for ever.
      if (!child.stderr!.readableEnded) {
        await Promise.race([once(child.stderr!, 'close'), sleep(500, undefined, { ref: false })])
      }
      child.stderr!.destroy()
      return {
        code: (code as number | null) ?? 128 + constants.signals[signal as NodeJS.Signals],
        stderr: Buffer.concat(stderr).toString(),
        isLate,
        ms,
      }
    })
    return {
      ended,
      hasEnded: () => child.exitCode !== null || child.signalCode !== null,
      isLate: () => isLate,
    }
  }
}

/** Ends what is still running, for when this one is interrupted. */
export function endAll(): void {
  for (const child of running) endGroup(child)
}

function endGroup({ pid }: ChildProcess): void {
  try {
    process.kill(-pid!, 'SIGKILL')
  } catch {
    // It has just ended.
  }
}

async function inFolder<Result>(action: (folder: string) => Promise<Result>): Promise<Result> {
  const folder = mkdtempSync(join(tmpdir(), 'pipeproof-'))
  const remove = () => rmSync(folder, { recursive: true, force: true, maxRetries: 3 })
  process.once('exit', remove)
  try {
    return await action(folder)
  } finally {
    process.off('exit', remove)
    remove()
  }
}

function readNotes(folder: string): Note[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(readFileSync(join(folder, name), 'utf8')) as Note)
}
