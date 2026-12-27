import { execFile } from 'node:child_process'
import { closeSync, constants, openSync, readSync, writeSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'

const { O_NONBLOCK, O_RDONLY, O_WRONLY } = constants

/** What a slow reader takes each time, and how long it waits before it takes more. */
const SIP = 4096
const SIP_MS = 4
const GULP = 1 << 16
/** The end of the output is where it is cut, so only that is read slowly. */
const SLOW_PART = 1 << 20

interface Progress {
  /** How much should come. */
  expected: number
  /** Whether the command has ended. */
  hasEnded: () => boolean
  isLate: () => boolean
}

/**
 * A pipe as the one of a shell. The pipes that Node.js makes for its children are sockets, which
 * hold more, so the same command can lose nothing there and be cut in a terminal.
 */
export class Pipe {
  readonly #reader: number
  readonly #writer: number
  /** What was already in it when the command started. */
  #filled = 0

  private constructor(path: string) {
    this.#reader = openSync(path, O_RDONLY | O_NONBLOCK)
    this.#writer = openSync(path, O_WRONLY)
  }

  static async create(path: string): Promise<Pipe> {
    await promisify(execFile)('mkfifo', ['-m', '600', path])
    return new Pipe(path)
  }

  /** For the command to write to. */
  get writer(): number {
    return this.#writer
  }

  /** Leaves no room in it, as when the reader has not read what came before. */
  fill(path: string): void {
    // This one can't wait, and the one of the command can, as in a shell.
    const writer = openSync(path, O_WRONLY | O_NONBLOCK)
    for (const size of [GULP, SIP, 1]) {
      const filler = Buffer.alloc(size)
      try {
        for (;;) this.#filled += writeSync(writer, filler)
      } catch (error) {
        if (!isEmptyOrFull(error)) throw error
      }
    }
    closeSync(writer)
  }

  /** From here on, only the command has it open, and the end of the command is the end of it. */
  closeWriter(): void {
    closeSync(this.#writer)
  }

  closeReader(): void {
    closeSync(this.#reader)
  }

  /** Reads until the end, slowly, and says how much the command got to write. */
  async drain({ expected, hasEnded, isLate }: Progress): Promise<number> {
    const buffer = Buffer.alloc(GULP)
    const total = this.#filled + expected
    let read = 0
    let quietSince = Date.now()
    while (!isLate()) {
      const isSlow = total - read <= SLOW_PART
      const size = this.#read(buffer, isSlow ? SIP : GULP)
      if (size === 0) break
      if (size) {
        read += size
        quietSince = Date.now()
      } else if (hasEnded() && Date.now() - quietSince > 1000) {
        // Something that the command left running still has the pipe.
        break
      }
      if (isSlow || !size) await sleep(SIP_MS)
    }
    return Math.max(0, read - this.#filled)
  }

  /** Undefined when there is nothing now, and 0 when nothing else will come. */
  #read(buffer: Buffer, size: number): number | undefined {
    try {
      return readSync(this.#reader, buffer, 0, size, null)
    } catch (error) {
      if (isEmptyOrFull(error)) return undefined
      throw error
    }
  }
}

const isEmptyOrFull = (error: unknown) => (error as NodeJS.ErrnoException).code === 'EAGAIN'
