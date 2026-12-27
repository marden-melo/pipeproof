import { findSourceMap } from 'node:module'
import { fileURLToPath } from 'node:url'
import type { Frame } from './evidence.ts'
import { original } from './places.ts'
import { sourceReader } from './source-maps.ts'

/** Enough to cross a library of command lines and get to who uses it. */
const DEPTH = 60

const own = new URL('.', import.meta.url)
const ownFiles = [own.href, fileURLToPath(own)]
const isOwn = (file: string) => ownFiles.some((folder) => file.startsWith(folder))

/** The calls that led here, from the innermost outwards, in the files that people wrote. */
export function captureFrames(): Frame[] {
  const read = sourceReader()
  return captureSites().flatMap((site) => {
    const file = site.getFileName() ?? site.getScriptNameOrSourceURL()
    const line = site.getLineNumber()
    if (!file || !line || file.startsWith('node:') || isOwn(file)) return []
    const frame = { file, line, column: site.getColumnNumber() ?? 1 }
    return [original(frame, findSourceMap(file)) ?? read(frame)]
  })
}

function captureSites(): NodeJS.CallSite[] {
  // The process is ending, but what still runs may have its own way of preparing a stack.
  const { stackTraceLimit, prepareStackTrace } = Error
  try {
    Error.stackTraceLimit = DEPTH
    Error.prepareStackTrace = (_, sites) => sites
    const { stack } = new Error() as { stack?: unknown }
    return Array.isArray(stack) ? (stack as NodeJS.CallSite[]) : []
  } finally {
    Error.stackTraceLimit = stackTraceLimit
    Error.prepareStackTrace = prepareStackTrace
  }
}
