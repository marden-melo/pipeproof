// Starts another program and leaves its output there, which is not the output of this one.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const file = fileURLToPath(new URL('exit.js', import.meta.url))
const child = spawn(process.execPath, [file, '40000'], { stdio: ['ignore', 'pipe', 'inherit'] })
child.on('exit', () => {
  console.log('done')
  child.stdout.destroy()
})
