// The same command, which now waits. Test it with: npx pipeproof -- node examples/fixed.js --json
import { orders } from './orders.js'

function main() {
  const isJson = process.argv.includes('--json')
  console.log(isJson ? JSON.stringify(orders, null, 2) : `${orders.length} orders`)
  return 0
}

process.exitCode = main()
