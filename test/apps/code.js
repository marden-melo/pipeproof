// All of it is written, but the exit code depends on who reads.
console.log('x'.repeat(100_000))
process.exitCode = process.stdout.writableNeedDrain ? 5 : 0
if (process.exitCode) console.error('the disk is full')
