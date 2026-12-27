// Without a listener, the error of a closed pipe is thrown.
if (process.argv[2] === 'handled') process.stdout.on('error', () => process.exit(0))
if (process.argv[2] === 'stuck') process.stdout.on('error', () => setInterval(() => {}, 1000))
process.stdout.write('x'.repeat(100_000))
