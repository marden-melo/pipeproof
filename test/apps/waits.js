// The ways of ending that the README recommends.
const [how, since] = process.argv.slice(2)
// Smaller each time that it runs, when it gets a time.
const text = 'x'.repeat(300_000 - (since ? Date.now() - since : 0))
if (how === 'flush') {
  console.log(text)
  await new Promise((resolve) => process.stdout.write('', resolve))
  process.exit(4)
}
console.log(text)
process.exitCode = 4
