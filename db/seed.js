// Simple seeder for demo database
const { MongoClient } = require('mongodb')

const url = process.env.MONGO_URL || 'mongodb://localhost:27017/demo'

const sampleBooks = [
  {
    _id: 1,
    title: 'The Pragmatic Programmer',
    author: 'Andrew Hunt, David Thomas',
    year: 1999,
    tags: ['software', 'craft'],
  },
  {
    _id: 2,
    title: 'Clean Architecture',
    author: 'Robert C. Martin',
    year: 2017,
    tags: ['architecture', 'software'],
  },
  {
    _id: 3,
    title: 'Gödel, Escher, Bach',
    author: 'Douglas Hofstadter',
    year: 1979,
    tags: ['ai', 'math', 'music'],
  },
  {
    _id: 4,
    title: 'Deep Work',
    author: 'Cal Newport',
    year: 2016,
    tags: ['focus', 'productivity'],
  },
]

;(async () => {
  const client = new MongoClient(url)
  try {
    await client.connect()
    const db = client.db()
    const col = db.collection('books')
    await col.deleteMany({})
    await col.insertMany(sampleBooks)
    console.log('Seeded books:', sampleBooks.length)
  } catch (err) {
    console.error(err)
    process.exit(1)
  } finally {
    await client.close()
  }
})()
