// Minimal MCP-style server over WebSocket using JSON-RPC 2.0 semantics
// Exposes: tools.list, tools.call with tools: getBooks, getBookById, addBook

import { WebSocketServer } from 'ws'
import { MongoClient } from 'mongodb'
import Ajv from 'ajv'

const ajv = new Ajv()
const PORT = process.env.PORT || 4000
const MONGO_URL = process.env.MONGO_URL || 'mongodb://localhost:27017/demo'

let col

const tools = [
  {
    name: 'getBooks',
    description: 'List books, optionally filtered by tag and/or year',
    input_schema: {
      type: 'object',
      properties: {
        tag: { type: 'string' },
        year: { type: 'number' },
      },
      additionalProperties: false,
    },
    handler: async ({ tag, year }) => {
      const query = {}
      if (tag) query.tags = tag
      if (typeof year === 'number') query.year = year
      return await col.find(query).toArray()
    },
  },
  {
    name: 'getBookById',
    description: 'Fetch a single book by numeric _id',
    input_schema: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'number' } },
      additionalProperties: false,
    },
    handler: async ({ id }) => {
      const doc = await col.findOne({ _id: id })
      if (!doc) throw new Error('Not found')
      return doc
    },
  },
  {
    name: 'addBook',
    description: 'Insert a new book document',
    input_schema: {
      type: 'object',
      required: ['_id', 'title', 'author', 'year'],
      properties: {
        _id: { type: 'number' },
        title: { type: 'string' },
        author: { type: 'string' },
        year: { type: 'number' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    },
    handler: async (doc) => {
      await col.insertOne(doc)
      return doc
    },
  },
]

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id, result }
}

async function initDb() {
  const client = new MongoClient(MONGO_URL)
  await client.connect()
  const db = client.db()
  col = db.collection('books')
}

const wss = new WebSocketServer({ port: PORT })

wss.on('listening', async () => {
  await initDb()
  console.log(`MCP-style WS server listening ws://localhost:${PORT}`)
})

wss.on('connection', (ws) => {
  ws.on('message', async (raw) => {
    let msg
    try {
      msg = JSON.parse(raw.toString())
    } catch {
      ws.send(JSON.stringify(rpcError(null, -32700, 'Parse error')))
      return
    }

    const { id, method, params } = msg

    try {
      if (method === 'tools.list') {
        const toolSummaries = tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.input_schema,
        }))
        ws.send(JSON.stringify(rpcResult(id, toolSummaries)))
        return
      }

      if (method === 'tools.call') {
        const { name, args } = params || {}
        const tool = tools.find((t) => t.name === name)
        if (!tool) {
          ws.send(JSON.stringify(rpcError(id, -32601, 'Unknown tool')))
          return
        }
        const validate = ajv.compile(tool.input_schema)
        if (!validate(args || {})) {
          ws.send(
            JSON.stringify(
              rpcError(
                id,
                -32602,
                'Invalid params: ' + JSON.stringify(validate.errors)
              )
            )
          )
          return
        }
        const result = await tool.handler(args || {})
        ws.send(JSON.stringify(rpcResult(id, result)))
        return
      }

      ws.send(JSON.stringify(rpcError(id, -32601, 'Method not found')))
    } catch (err) {
      ws.send(
        JSON.stringify(rpcError(id, -32000, err.message || 'Server error'))
      )
    }
  })
})
