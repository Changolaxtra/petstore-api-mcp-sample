# Tool Contracts: `mcp/pet` — `PetService` (new tools)

Each tool is an MCP capability exposed by `PetService` over Streamable HTTP (`/mcp`), consumed by an LLM agent or an MCP inspection tool. These contracts describe the LLM-facing capability surface — the underlying HTTP calls to `packages/api` are an implementation detail covered in `plan.md`/`research.md`, not part of this contract.

## `update_pet`

- **Description (advertised to the model)**: "Replaces an existing pet's full record in the Pet Store. Requires the pet's id, name, and at least one photo URL; category, tags, and status are optional. This replaces the entire record — any attribute not included is not preserved from the previous record."
- **Input**: `UpdatePetInput` — `id` (number, required), `name` (string, required, non-empty), `photoUrls` (string[], required, ≥1 non-empty entry), `category` (optional), `tags` (optional), `status` (optional enum).
- **Success output**: The updated `Pet` record as held by the Pet Store system after the replace.
- **Error outputs**:
  - `validation` — missing/empty `id`, `name`, or `photoUrls` (caught before any network call), or the API rejects the submitted shape.
  - `not_found` — no pet exists with the given `id`; no data is altered.
  - `transient` — the Pet Store system is unreachable or returns a 5xx.

## `get_pet_by_id`

- **Description (advertised to the model)**: "Fetches a single pet's current details by id from the Pet Store."
- **Input**: `GetPetByIdInput` — `petId` (number, required).
- **Success output**: The matching `Pet` record.
- **Error outputs**:
  - `validation` — missing/invalid `petId` (caught before any network call).
  - `not_found` — no pet exists with the given `petId`.
  - `transient` — the Pet Store system is unreachable or returns a 5xx.

## `find_pets_by_status`

- **Description (advertised to the model)**: "Lists pets in the Pet Store currently in one or more of the given statuses (available, pending, sold)."
- **Input**: `FindPetsByStatusInput` — `status` (array of `'available' | 'pending' | 'sold'`, required, ≥1 entry, each value must be one of the three known statuses).
- **Success output**: `{ pets: Pet[] }` — every pet currently in any of the requested statuses; `pets` is an empty array if none match. (Wrapped in an object, not returned as a bare array, because MCP's `structuredContent` must be a JSON object — research.md §7.)
- **Error outputs**:
  - `validation` — no status given, or a status value outside the known set (caught before any network call, per research.md §5).
  - `transient` — the Pet Store system is unreachable or returns a 5xx.

## `find_pets_by_tags`

- **Description (advertised to the model)**: "Lists pets in the Pet Store carrying at least one of the given tags."
- **Input**: `FindPetsByTagsInput` — `tags` (string[], required, ≥1 non-empty entry).
- **Success output**: `{ pets: Pet[] }` — every pet carrying at least one of the requested tags; `pets` is an empty array if none match. (Same object-wrapping reason as `find_pets_by_status`.)
- **Error outputs**:
  - `validation` — no tags given (caught before any network call, per research.md §6).
  - `transient` — the Pet Store system is unreachable or returns a 5xx.

## `delete_pet`

- **Description (advertised to the model)**: "Permanently deletes a pet record from the Pet Store by id. This cannot be undone."
- **Input**: `DeletePetInput` — `petId` (number, required).
- **Success output**: A deletion confirmation for the given `petId` (e.g. `{ petId, deleted: true }`).
- **Error outputs**:
  - `validation` — missing/invalid `petId` (caught before any network call).
  - `not_found` — no pet exists with the given `petId`; repeating the same delete call reports `not_found`, never a false success.
  - `transient` — the Pet Store system is unreachable or returns a 5xx.

## Shared error shape (unchanged from `create_pet`, see `mcp/http/tool-error.ts`)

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
