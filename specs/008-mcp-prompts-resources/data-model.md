# Phase 1 Data Model: Prompts & Resources — Inventory

No new persistent entities, and no new DTO/input classes — all three primitives in this feature take no input. This document describes the shape each primitive reads and returns, and the one shared-module change (generalizing the error mapper to support a plain-message error path, research.md §2).

## Inventory (existing, reused — not redefined)

Same `Record<string, number>` shape `get_inventory` (`007-mcp-store-tools`) already returns from `GET /store/inventory`: each known pet status mapped to its current count. Not modeled by a dedicated schema — the API's response body is used directly.

## Pet Status (existing, reused — not redefined)

The existing `KNOWN_PET_STATUSES = ['available', 'pending', 'sold']` constant already defined in `mcp/pet/index.ts` (used today to validate `find_pets_by_status`'s input). Not re-derived from the OpenAPI contract at a new call site — the enum is inline on the `Pet`/`Order` schemas there, not its own resource.

## Stock Health Assessment (new — not persisted)

The `inventory_health_check` prompt's derived output. Computed fresh on every invocation from a live `Inventory` read; not modeled by a class/schema since it only ever exists as prompt response text.

| Field (conceptual) | Source |
|---|---|
| Per-status counts | The `Inventory` map, as-is. |
| Low-stock flags | Any status whose count is `<= LOW_STOCK_THRESHOLD` (constant, value `5` — spec.md Assumptions). Inclusive at the boundary (spec.md Edge Cases). |
| Overall verdict | "healthy" if no status is flagged low; otherwise names the low statuses. |

**Outcome mapping**: Inventory fetch succeeds → `{ messages: [{ role: 'user', content: { type: 'text', text: <counts + low-stock call-outs + verdict> } }] }`. Inventory fetch fails (Pet Store unreachable/erroring) → a plain `Error` is thrown with a clear message (research.md §2); LeanMCP's `GetPromptRequestSchema` handler surfaces this as a JSON-RPC error, not a successful prompt result.

## `inventory_snapshot` (new `@Resource`, `mcp/store/index.ts`)

Takes no input. Reads the same live `Inventory` data as `get_inventory`/`inventory_health_check` (shared internal fetch, research.md §3) and returns it unwrapped, so the resource's JSON content matches `get_inventory`'s success output exactly.

**Outcome mapping**: 200 → the `Inventory` record, rendered as the resource's JSON text content. Pet Store unreachable/erroring → a plain `Error` thrown (research.md §2); LeanMCP's `ReadResourceRequestSchema` handler surfaces this as a JSON-RPC error, not a successful read.

**Registration**: `uri: 'petstore://inventory-snapshot'` (explicit — research.md §4), `mimeType: 'application/json'`, registered `name` is the method key `inventory_snapshot`.

## `pet_status_values` (new `@Resource`, `mcp/pet/index.ts`)

Takes no input, makes no API call (research.md §5). Returns `{ values: KNOWN_PET_STATUSES }` — a static object wrapping the existing constant.

**Outcome mapping**: Always succeeds with the same static value; no error path.

**Registration**: `uri: 'petstore://pet-status-values'` (explicit — research.md §4), `mimeType: 'application/json'`, registered `name` is the method key `pet_status_values`.

## Shared module change: `mcp/http/error-mapper.ts`

| Export | Change |
|---|---|
| `buildApiErrorDetails(error, resourceLabel)` (new, internal) | Extracts the existing 404/5xx/network/unexpected-error branching out of `throwApiCallError` into a pure function returning `{ errorCategory, isRetryable, message }`, so both error-reporting paths below share one decision tree. |
| `throwApiCallError(error, attemptedQuery, resourceLabel)` (existing, unchanged signature/behavior) | Now implemented by calling `buildApiErrorDetails` and passing the result into `throwStructuredError` — same `StructuredToolErrorBody` JSON-in-`message` output as before (`007-mcp-store-tools`), used by `@Tool` methods only. |
| `throwPlainApiError(error, resourceLabel)` (new) | Calls `buildApiErrorDetails`, then `throw new Error(details.message)` — no JSON envelope. Used by the new `@Prompt`/`@Resource` methods only (research.md §2). |

No change to `mcp/http/tool-error.ts`'s `ErrorCategory` union, `StructuredToolErrorBody`, or `ToolErrorContent` shapes, and no change to any existing `@Tool` method's behavior or advertised error shape.
