// Runs in every Node.js process of the command, before its own code. All that it does is to look,
// at the end, at what was still to be printed. It must never break the command.
{
  const LOADED = Symbol.for('pipeproof')
  const { PIPEPROOF_DIR: folder } = process.env
  const { isMainThread } = process.getBuiltinModule('node:worker_threads')
  // What a worker prints goes through the main thread.
  if (folder && isMainThread && !(LOADED in globalThis)) {
    Object.defineProperty(globalThis, LOADED, { value: true })
    process.on('exit', () => {
      try {
        const { fstatSync, statSync } = process.getBuiltinModule('node:fs')
        const [tested, stdout] = [statSync(`${folder}/pipe`), fstatSync(1)]
        // A process that prints somewhere else, such as to another process, is not the one.
        if (tested.ino !== stdout.ino || tested.dev !== stdout.dev) return
        const { writableLength } = process.stdout
        if (!writableLength) return
        // When Node.js runs the TypeScript files directly, this is one of them too.
        const extension = __filename.endsWith('.cts') ? 'ts' : 'js'
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- only when it is needed
        const { writeNote } = require(`./at-exit.${extension}`) as typeof import('./at-exit.ts')
        writeNote(folder, writableLength)
      } catch {
        // Then only what arrived tells what happened.
      }
    })
  }
}
