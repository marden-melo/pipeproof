export const orders = Array.from({ length: 3000 }, (_, index) => ({
  id: index + 1,
  customer: `customer ${index % 40}`,
  total: 10 + (index % 90),
}))
