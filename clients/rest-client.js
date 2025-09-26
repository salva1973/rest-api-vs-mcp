// Simple REST client to show usage
const base = process.env.REST_URL || 'http://localhost:3000'

async function main() {
  const res1 = await fetch(`${base}/books`)
  const list = await res1.json()
  console.log(
    'REST /books =>',
    list.map((b) => b.title)
  )

  const res2 = await fetch(`${base}/books/2`)
  const one = await res2.json()
  console.log('REST /books/2 =>', one)

  const res3 = await fetch(`${base}/books`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      _id: 5,
      title: 'Refactoring',
      author: 'Martin Fowler',
      year: 1999,
      tags: ['software'],
    }),
  })
  const created = await res3.json()
  console.log('POST /books =>', created)
}

main().catch(console.error)
