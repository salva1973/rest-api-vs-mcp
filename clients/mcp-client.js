// Minimal JSON-RPC over WebSocket client for our MCP-style server
import WebSocket from 'ws'

const url = process.env.MCP_URL || 'ws://localhost:4000'

function rpc(ws, id, method, params) {
  return new Promise((resolve, reject) => {
    function onMsg(raw) {
      const msg = JSON.parse(raw.toString())
      if (msg.id !== id) return // ignore other messages
      ws.off('message', onMsg)
      if (msg.error) reject(msg.error)
      else resolve(msg.result)
    }
    ws.on('message', onMsg)
    ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }))
  })
}

async function main() {
  const ws = new WebSocket(url)
  await new Promise((res) => ws.once('open', res))

  const tools = await rpc(ws, 1, 'tools.list')
  console.log(
    'MCP tools:',
    tools.map((t) => t.name)
  )

  const list = await rpc(ws, 2, 'tools.call', { name: 'getBooks', args: {} })
  console.log(
    'tools.call getBooks =>',
    list.map((b) => b.title)
  )

  const one = await rpc(ws, 3, 'tools.call', {
    name: 'getBookById',
    args: { id: 2 },
  })
  console.log('tools.call getBookById(2) =>', one)

  const created = await rpc(ws, 4, 'tools.call', {
    name: 'addBook',
    args: {
      _id: 6,
      title: 'Designing Data-Intensive Applications',
      author: 'Martin Kleppmann',
      year: 2017,
      tags: ['data'],
    },
  })
  console.log('tools.call addBook =>', created)

  ws.close()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
