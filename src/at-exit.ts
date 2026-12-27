import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Note } from './evidence.ts'
import { captureFrames } from './frames.ts'

/** Writes down what this process still had to print when it was ended. */
export function writeNote(folder: string, pending: number): void {
  const by = /\bprocess\.(?:exit|reallyExit) \(node:/.test(fullStack()) ? 'process.exit' : 'error'
  const note: Note = { pending, by, frames: by === 'process.exit' ? captureFrames() : [] }
  writeFileSync(join(folder, `${process.pid}.json`), JSON.stringify(note), { mode: 0o600 })
}

function fullStack(): string {
  const { stackTraceLimit, prepareStackTrace } = Error
  try {
    Error.stackTraceLimit = Infinity
    // Without one of the app, the stack is the usual text.
    Reflect.deleteProperty(Error, 'prepareStackTrace')
    return String(new Error().stack)
  } finally {
    Error.stackTraceLimit = stackTraceLimit
    Error.prepareStackTrace = prepareStackTrace
  }
}
