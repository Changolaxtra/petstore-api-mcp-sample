# Tool Contracts: `mcp/store` — `StoreService` (new tools)

Each tool is an MCP capability exposed by `StoreService` over Streamable HTTP (`/mcp`), consumed by an LLM agent or an MCP inspection tool. These contracts describe the LLM-facing capability surface — the underlying HTTP calls to `packages/api` are an implementation detail covered in `plan.md`/`research.md`, not part of this contract.

## `get_inventory`

- **Description (advertised to the model)**: "Returns the current count of pets in the Pet Store grouped by status (e.g. available, pending, sold)."
- **Input**: none.
- **Success output**: A map of status name to count, e.g. `{ "available": 12, "pending": 3, "sold": 7 }`. Statuses with zero pets are still included with a count of `0`.
- **Error outputs**:
  - `transient` — the Pet Store system is unreachable or returns a 5xx.

## `place_order`

- **Description (advertised to the model)**: "Places a new order for a pet in the Pet Store. Requires the pet's id and a positive quantity; ship date, status, and completion flag are optional."
- **Input**: `PlaceOrderInput` — `petId` (number, required), `quantity` (number, required, ≥1), `shipDate` (optional ISO 8601 string), `status` (optional, one of `placed`/`approved`/`delivered`), `complete` (optional boolean).
- **Success output**: The placed `Order` record, including its server-assigned `id`.
- **Error outputs**:
  - `validation` — missing/invalid `petId`, missing/non-positive `quantity`, or an unrecognized `status` (caught before any network call), or the API rejects the submitted shape.
  - `not_found` — the given `petId` does not reference an existing pet; no order is created.
  - `transient` — the Pet Store system is unreachable or returns a 5xx.

## `get_order_by_id`

- **Description (advertised to the model)**: "Fetches a single order's current details by id from the Pet Store."
- **Input**: `GetOrderByIdInput` — `orderId` (number, required).
- **Success output**: The matching `Order` record.
- **Error outputs**:
  - `validation` — missing/invalid `orderId` (caught before any network call).
  - `not_found` — no order exists with the given `orderId`.
  - `transient` — the Pet Store system is unreachable or returns a 5xx.

## `delete_order`

- **Description (advertised to the model)**: "Cancels (permanently deletes) an order in the Pet Store by id. This cannot be undone."
- **Input**: `DeleteOrderInput` — `orderId` (number, required).
- **Success output**: A cancellation confirmation for the given `orderId` (e.g. `{ orderId, deleted: true }`).
- **Error outputs**:
  - `validation` — missing/invalid `orderId` (caught before any network call).
  - `not_found` — no order exists with the given `orderId`; repeating the same cancellation reports `not_found`, never a false success.
  - `transient` — the Pet Store system is unreachable or returns a 5xx.

## Shared error shape (unchanged from `create_pet`/pet tools, see `mcp/http/tool-error.ts`)

Every error above is delivered as a LeanMCP tool error whose `message` is `"Error: " + JSON.stringify(body)`, where `body` is:

```json
{
  "isError": true,
  "content": {
    "errorCategory": "validation | not_found | transient | permanent",
    "isRetryable": false,
    "message": "human-readable explanation",
    "attempted_query": "tool_name(args...) description, or null",
    "partial_results": null
  }
}
```
