// Interactive MCP-style client: connects via WebSocket, shows tools (tools.list),
// lets the user inspect and invoke them from a shell-like prompt.
// Usage:
//   node clients/mcp-cli.js                # uses ws://localhost:4000 by default
//   MCP_URL=ws://localhost:4000 node clients/mcp-cli.js
//   node clients/mcp-cli.js --url ws://localhost:4000

import WebSocket from 'ws'
import readline from 'node:readline'
import { stdin as input, stdout as output } from 'node:process'

const urlArg = process.argv.find((a, i, arr) => a === '--url' && arr[i + 1])
  ? process.argv[process.argv.indexOf('--url') + 1]
  : null
const URL = process.env.MCP_URL || urlArg || 'ws://localhost:4000'

let msgId = 1
function rpc(ws, method, params) {
  return new Promise((resolve, reject) => {
    const id = msgId++
    const handler = (raw) => {
      try {
        const msg = JSON.parse(raw.toString())
        if (msg.id !== id) return
        ws.off('message', handler)
        if (msg.error)
          reject(new Error(msg.error.message || JSON.stringify(msg.error)))
        else resolve(msg.result)
      } catch (e) {
        reject(e)
      }
    }
    ws.on('message', handler)
    ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }))
  })
}

function printTitle(t) {
  console.log(`\n\x1b[36m${t}\x1b[0m`)
}
function printHint(t) {
  console.log(`\x1b[90m${t}\x1b[0m`)
}
function printError(t) {
  console.error(`\x1b[31m${t}\x1b[0m`)
}
function printOk(t) {
  console.log(`\x1b[32m${t}\x1b[0m`)
}

function pretty(x) {
  return JSON.stringify(x, null, 2)
}

function createRepl(tools, ws) {
  const rl = readline.createInterface({ input, output, prompt: '\nMCP> ' })
  let lastResult = null

  printTitle('MCP interactive client')
  console.log('Connected to', URL)
  printHint('Type `help` to see commands.')

  rl.on('line', async (line) => {
    const text = line.trim()
    if (!text) return rl.prompt()

    const [cmd, ...rest] = splitArgs(text)

    try {
      if (cmd === 'help') {
        console.log(`\nCommands:
  list                         Show available tools
  describe <tool>              Show schema for a tool
  call <tool> [JSON-args]      Invoke tool with optional JSON args
  last                         Print last result
  url                          Show current server URL
  exit | quit                  Leave
`)
      } else if (cmd === 'url') {
        console.log(URL)
      } else if (cmd === 'list') {
        const fresh = await rpc(ws, 'tools.list')
        tools.splice(0, tools.length, ...fresh)
        printTitle('Tools')
        fresh.forEach((t, i) => {
          console.log(` ${i + 1}. \x1b[33m${t.name}\x1b[0m — ${t.description}`)
        })
      } else if (cmd === 'describe') {
        const name = rest[0]
        if (!name) throw new Error('Usage: describe <tool>')
        const tool = tools.find((t) => t.name === name)
        if (!tool) throw new Error('Unknown tool. Run `list`.')
        printTitle(`Schema for ${name}`)
        console.log(pretty(tool.input_schema || {}))
      } else if (cmd === 'call') {
        const name = rest[0]
        if (!name) throw new Error('Usage: call <tool> [JSON-args]')
        const tool = tools.find((t) => t.name === name)
        if (!tool) throw new Error('Unknown tool. Run `list`.')
        const json = rest.slice(1).join(' ').trim()
        let args = {}
        if (json) {
          try {
            args = JSON.parse(json)
          } catch {
            throw new Error('Args must be valid JSON, e.g. {"id":2}')
          }
        } else {
          // Interactive prompt for args based on JSON Schema
          args = await promptForArgs(tool.input_schema, rl)
        }
        printHint(`Invoking ${name} with ${JSON.stringify(args)}`)
        const result = await rpc(ws, 'tools.call', { name, args })
        lastResult = result
        printOk('Result:')
        console.log(pretty(result))
      } else if (cmd === 'last') {
        if (lastResult == null) console.log('No previous result.')
        else console.log(pretty(lastResult))
      } else if (cmd === 'exit' || cmd === 'quit') {
        rl.close()
        ws.close()
        return
      } else {
        printError('Unknown command. Type `help`.')
      }
    } catch (e) {
      printError(e.message || String(e))
    } finally {
      rl.prompt()
    }
  })

  rl.on('close', () => process.exit(0))
  rl.prompt()
}

function splitArgs(s) {
  // naive splitter: first token is command, rest kept as-is so JSON remains intact
  const [first, ...rest] = s.split(/\s+/)
  return [
    first,
    ...(s.slice(first.length).trim() ? [s.slice(first.length).trim()] : []),
  ]
}

async function promptForArgs(schema, rl) {
  const props = schema && schema.properties ? schema.properties : {}
  const required = new Set(
    schema && Array.isArray(schema.required) ? schema.required : []
  )
  const keys = Object.keys(props)
  const result = {}

  for (const k of keys) {
    const p = props[k]
    const need = required.has(k)
    const type = Array.isArray(p.type) ? p.type.join('|') : p.type
    const hint = type ? ` (${type})` : ''
    const answer = await ask(rl, `${need ? '*' : ''}${k}${hint}: `)
    if (!answer) {
      if (need) console.log('  (required but left blank)')
      continue
    }
    result[k] = coerce(answer, p.type)
  }
  return result
}

function coerce(val, type) {
  if (!type) return tryJson(val)
  if (Array.isArray(type)) return tryJson(val)
  if (type === 'number' || type === 'integer') {
    const n = Number(val)
    if (Number.isNaN(n)) return tryJson(val)
    return n
  }
  if (type === 'boolean') {
    if (/^(true|false)$/i.test(val)) return /^true$/i.test(val)
    return tryJson(val)
  }
  if (type === 'array' || type === 'object') return tryJson(val)
  return val // string
}

function tryJson(s) {
  try {
    return JSON.parse(s)
  } catch {
    return s
  }
}

async function main() {
  const ws = new WebSocket(URL)
  await new Promise((res) => ws.once('open', res))
  const tools = await rpc(ws, 'tools.list')
  createRepl(tools, ws)
}

function ask(rl, q) {
  return new Promise((res) => rl.question(q, res))
}

main().catch((err) => {
  printError(err.stack || String(err))
  process.exit(1)
})
