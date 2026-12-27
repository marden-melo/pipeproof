console.log('x'.repeat(100_000))
setTimeout(() => {
  throw new Error('boom')
}, 5)
