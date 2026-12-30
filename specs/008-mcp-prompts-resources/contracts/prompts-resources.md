# Capability Contracts: Prompts & Resources — Inventory (new primitives)

Each primitive below is exposed by the tool server over Streamable HTTP (`/mcp`) via standard MCP operations (`prompts/list`+`prompts/get`, `resources/list`+`resources/read`), consumed by an LLM agent, its client, or an MCP inspection tool. These contracts describe the LLM/client-facing surface — the underlying HTTP calls to `packages/api` are an implementation detail covered in `plan.md`/`research.md`, not part of this contract.

## Prompt: `inventory_health_check` (`StoreService`)

- **Description (advertised to the model/client)**: "Reports current Pet Store inventory levels by status and flags any status running low on stock."
- **Arguments**: none.
- **Success result**: A `GetPromptResult` with one `user`-role text message whose content states the current count for every known status, explicitly names any status at or below the low-stock threshold (5), and gives an overall verdict ("stock levels are healthy" / "N status(es) running low: ...").
- **Failure result**: If the Pet Store system is unreachable or errors while fetching inventory, the `prompts/get` call fails with a clear, human-readable error (no JSON-RPC success response) — never a fabricated or partial stock-health message.

## Resource: `inventory-snapshot` (`uri: petstore://inventory-snapshot`, `StoreService`)

- **Description (advertised to the model/client)**: "Read-only snapshot of current Pet Store inventory counts by status, equivalent to the get_inventory tool's output."
- **MIME type**: `application/json`.
- **Input**: none.
- **Success result**: The same `Record<string, number>` status-to-count map `get_inventory` returns (e.g. `{ "available": 12, "pending": 3, "sold": 7 }`), rendered as the resource's JSON text content. Always a live read — never a value cached from an earlier read.
- **Failure result**: If the Pet Store system is unreachable or errors, the `resources/read` call fails with a clear, human-readable error — never stale or fabricated data.

## Resource: `pet-status-values` (`uri: petstore://pet-status-values`, `PetService`)

- **Description (advertised to the model/client)**: "Static reference list of the valid Pet Store pet status values."
- **MIME type**: `application/json`.
- **Input**: none.
- **Success result**: `{ "values": ["available", "pending", "sold"] }`, identical on every read. Does not depend on the Pet Store system being reachable.
- **Failure result**: None — this resource has no failure mode; it never calls the Pet Store API.

## Shared error shape for prompt/resource failures (new — distinct from the `@Tool` error shape)

Unlike existing `@Tool` errors (`007-mcp-store-tools`'s `StructuredToolErrorBody`, a JSON blob encoded into a fixed `"Error: " + message` string inside a successful-looking `CallToolResult`), a failure from `inventory_health_check` or `inventory-snapshot` surfaces as a genuine JSON-RPC error (research.md §2) — there is no `isError`/`content[]` envelope to parse. The error's `message` is one of:

- `` `Failed to get prompt inventory_health_check: <clear description>` `` (prompt failures), or
- `` `Failed to read resource petstore://inventory-snapshot: <clear description>` `` (resource failures),

where `<clear description>` reports the Pet Store system being unreachable/erroring in plain language — never a raw Axios exception or stack trace, and never a second JSON blob nested inside the text.
