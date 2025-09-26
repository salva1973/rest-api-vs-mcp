# REST APIS vs MCP

## How to run

```bash
# 1) Start DB + APIs and seed
docker compose up -d mongo
# wait a moment for mongo to be ready
docker compose build seed
docker compose run --rm seed
# then start both servers
docker compose up -d rest mcp

# 2) Test REST with curl
curl http://localhost:3000/books
curl http://localhost:3000/books/2
curl -X POST http://localhost:3000/books \
  -H 'content-type: application/json' \
  -d '{"_id":7,"title":"Accelerate","author":"Forsgren et al.","year":2018,"tags":["devops"]}'

# 3) Run the sample clients from the host
node clients/rest-client.js
node clients/mcp-client.js

# Run the interactive client
MCP_URL=ws://localhost:4000 node clients/mcp-cli.js
# or
node clients/mcp-cli.js --url ws://localhost:4000
```

---

## What to observe

- **REST**

  - Fixed routes: `/books`, `/books/:id`, `POST /books`.
  - You must know endpoints and their shapes ahead of time.

- **MCP‑style**
  - Discovery: `tools.list` returns available capabilities and input schemas.
  - Invocation: `tools.call { name, args }` runs the tool with JSON-schema validation.
  - No fixed URL paths; the client learns what exists at runtime.

This contrast mirrors the essence of MCP versus REST/GraphQL.

## What’s going on with the MCP example?

### REST side

- You already know that `/books`, `/books/:id`, and `POST /books` exist.
- The client (REST client or `curl`) is coded to call those specific routes.
- The server has a **fixed interface** that must be known in advance.
- Data is returned in JSON, but the shape of the response is dictated by the server.

👉 **Tight coupling**: client and server must share API docs ahead of time.

---

### MCP-style side

Here’s the workflow:

#### 1. Discovery (`tools.list`)

The client doesn’t need to know any endpoints. It asks:

```json
{ "jsonrpc": "2.0", "id": 1, "method": "tools.list" }
```

The server replies with available tools:

```json
[
  { "name": "getBooks", "description": "List books…", "input_schema": {...} },
  { "name": "getBookById", "description": "Fetch book by id", "input_schema": {...} },
  { "name": "addBook", "description": "Insert book doc", "input_schema": {...} }
]
```

Each tool has a JSON Schema describing valid inputs.

#### 2. Invocation (`tools.call`)

The client can then call a tool dynamically:

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools.call",
  "params": { "name": "getBookById", "args": { "id": 2 } }
}
```

- The server validates inputs against the schema.
- Executes the handler.
- Returns the result.

#### 3. Runtime flexibility

- The client didn’t need to know /books/:id in advance.
- If a new tool like searchBooksByAuthor is added, tools.list reveals it, and the client (or AI) can immediately use it.

Loose coupling: discovery + validation at runtime.

### Why this matters for AI

- AI models are bad at remembering fragile URLs like /api/v1/books/:id?expand=author.
- But they can reason with tools:
  “I see a tool called getBooks. Input: { tag, year }. Output: array of book docs.”
- Then safely call it with validated arguments.

This makes MCP a natural fit for AI “tool use”: the model doesn’t need pre-programmed endpoints, it can discover and adapt.

### Analogy

- REST = going to a restaurant with a fixed menu in your pocket. You must know the codes (“#17 = noodles”) before arriving.
- MCP-style = walking in, asking “What dishes do you have?”, seeing a list with ingredients, and then ordering what you want.

# REST vs GraphQL vs MCP vs gRPC – Quick Comparison

## REST API

| Aspect              | Details                                               |
| ------------------- | ----------------------------------------------------- |
| **Discovery**       | Fixed endpoints must be known/documented in advance   |
| **Interface**       | URLs and query parameters (`/books/:id?year=2020`)    |
| **Coupling**        | Tight: client code must match server routes           |
| **Validation**      | Usually handled ad-hoc in server code                 |
| **Flexibility**     | Harder to extend (new routes = update docs/clients)   |
| **Designed for**    | Human developers consuming APIs                       |
| **Response format** | JSON defined by server                                |
| **Analogy**         | Restaurant with a fixed menu you must know beforehand |

---

## GraphQL

| Aspect              | Details                                                              |
| ------------------- | -------------------------------------------------------------------- |
| **Discovery**       | Schema introspection exposes available types, queries, and mutations |
| **Interface**       | Single endpoint (`/graphql`) with flexible queries                   |
| **Coupling**        | Medium: clients know schema, but still rely on server-defined schema |
| **Validation**      | Strong typing via GraphQL schema                                     |
| **Flexibility**     | High: clients request only the fields they need                      |
| **Designed for**    | Frontend apps needing flexible data fetching (React, mobile)         |
| **Response format** | JSON defined by client’s query                                       |
| **Analogy**         | Buffet: you pick exactly which items you want from the spread        |

---

## MCP (Model Context Protocol)

| Aspect              | Details                                                                 |
| ------------------- | ----------------------------------------------------------------------- |
| **Discovery**       | `tools.list` exposes available tools with names, descriptions, schemas  |
| **Interface**       | Named tools with JSON Schemas describing inputs/outputs                 |
| **Coupling**        | Loose: client (or AI) can adapt at runtime                              |
| **Validation**      | Input automatically validated against JSON Schema before tool runs      |
| **Flexibility**     | Very high: new tools automatically discoverable via `tools.list`        |
| **Designed for**    | AI/agents that need to reason about and invoke capabilities dynamically |
| **Response format** | JSON-RPC 2.0 result, schema-driven                                      |
| **Analogy**         | Restaurant where you ask “What dishes do you have?” and get a live menu |

---

## gRPC

| Aspect              | Details                                                                  |
| ------------------- | ------------------------------------------------------------------------ |
| **Discovery**       | Service definitions in `.proto` files, shared ahead of time              |
| **Interface**       | RPC methods with strongly typed request/response messages                |
| **Coupling**        | Medium: clients and servers share generated code from `.proto` schema    |
| **Validation**      | Strong typing enforced by Protocol Buffers (Protobuf)                    |
| **Flexibility**     | High efficiency, but adding methods requires updating `.proto` contracts |
| **Designed for**    | High-performance microservices, internal service-to-service comms        |
| **Response format** | Compact Protobuf (binary) over HTTP/2, supports streaming                |
| **Analogy**         | Walkie-talkie protocol: concise, fast, requires knowing the right codes  |

### REST → GraphQL → MCP Progression

```mermaid
flowchart LR
    A[REST API] --> B[GraphQL] --> C[MCP]

    A:::rest
    B:::graphql
    C:::mcp

    classDef rest fill=#fdd,stroke=#c00,stroke-width=2px
    classDef graphql fill=#dfd,stroke=#080,stroke-width=2px
    classDef mcp fill=#ddf,stroke=#00c,stroke-width=2px

    A:::rest
    B:::graphql
    C:::mcp

    %% descriptions
    A:::rest ---| "Fixed endpoints\nTight coupling" | A
    B:::graphql ---| "Schema introspection\nFlexible queries" | B
    C:::mcp ---| "Tool discovery\nRuntime adaptation" | C
```

### How to read it

- REST: fixed, predefined menu of endpoints.
- GraphQL: single endpoint, flexible queries, schema introspection.
- MCP: tools are self-describing and discoverable at runtime, perfect for AI agents.

### REST vs GraphQL vs MCP – Flexibility vs Discovery

```mermaid
xychart-beta
    title "API Paradigms"
    x-axis "Flexibility" 0 --> 10
    y-axis "Discovery / Self-Description" 0 --> 10

    point "REST" x=3 y=2
    point "GraphQL" x=7 y=6
    point "MCP" x=9 y=9
```
