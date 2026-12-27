// Prints a list and leaves without waiting for it to be written.
const [size = '4000', when] = process.argv.slice(2)
const more = when === 'varies' ? Date.now() % 4000 : 0
const items = Array.from({ length: Number(size) + more }, (_, id) => ({ id, name: `item ${id}` }))
if (when === 'changes') items.push({ at: performance.now() })

function finish(code) {
  process.exit(code)
}

console.log(JSON.stringify(items))
finish(3)
