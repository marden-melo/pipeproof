// A command that loses its output. Test it with: npx pipeproof -- node examples/list.js --json
import { orders } from './orders.js'

function main() {
  const isJson = process.argv.includes('--json')
  console.log(isJson ? JSON.stringify(orders, null, 2) : `${orders.length} orders`)
  return 0
}

process.exit(main())
