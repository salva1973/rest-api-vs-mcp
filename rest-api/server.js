import express from 'express'
import morgan from 'morgan'
import { MongoClient } from 'mongodb'

const app = express()
app.use(express.json())
app.use(morgan('dev'))

const MONGO_URL = process.env.MONGO_URL || 'mongodb://localhost:27017/demo'
const PORT = process.env.PORT || 3000

let col

async function init() {
  const client = new MongoClient(MONGO_URL)
  await client.connect()
  const db = client.db()
  col = db.collection('books')
}

// REST endpoints
app.get('/books', async (req, res) => {
  const { tag, year } = req.query
  const query = {}
  if (tag) query.tags = tag
  if (year) query.year = Number(year)
  const books = await col.find(query).toArray()
  res.json(books)
})

app.get('/books/:id', async (req, res) => {
  const id = Number(req.params.id)
  const book = await col.findOne({ _id: id })
  if (!book) return res.status(404).json({ error: 'Not found' })
  res.json(book)
})

app.post('/books', async (req, res) => {
  const doc = req.body
  if (!doc || !doc._id) return res.status(400).json({ error: 'Missing _id' })
  await col.insertOne(doc)
  res.status(201).json(doc)
})

app.listen(PORT, async () => {
  await init()
  console.log(`REST API listening on http://localhost:${PORT}`)
})
