# Phase 1 Data Model: Tools — Store (`mcp/store` — `StoreService`)

No new persistent entities — `packages/mcp` holds no database (Principle III). This document describes the shapes each tool's input class and return value take, all derived from the already-generated `components['schemas']['Order']` in `packages/mcp/mcp/http/types.generated.ts` (itself generated from `packages/api/swagger/openapi_pet_store.json`), plus the one shared-module change (generalizing the error mapper's resource-label wording).

## Order (existing, reused — not redefined)

Already modeled by `components['schemas']['Order']` and consumed as-is by every order-related tool below:

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | `number` | server-assigned | Present on existing orders; absent before placement. |
| `petId` | `number` | yes | References a pet in the Pet Store system. |
| `quantity` | `number` | yes | Must be a positive integer. |
| `shipDate` | `string` (ISO 8601 date-time) | no | Optional. |
| `status` | `'placed' \| 'approved' \| 'delivered'` | no | Defaults to `placed` server-side if omitted on placement. |
| `complete` | `boolean` | no | Defaults to `false` server-side if omitted on placement. |

## Inventory (existing, reused — not a persisted entity)

A read-only summary returned by `GET /store/inventory`: `Record<string, number>` mapping each known pet status to its current count. Not modeled by a dedicated schema/DTO — the API's response body is used directly as the tool's output.

## PlaceOrderInput (new — `mcp/store/dto/place-order.input.ts`)

| Field | Type | Required | Validation |
|---|---|---|---|
| `petId` | `number` | yes | Must be present and a valid integer. |
| `quantity` | `number` | yes | Must be present and a positive integer (≥1). |
| `shipDate` | `string` | no | ISO 8601 date-time string, passed through as-is if present. |
| `status` | `'placed' \| 'approved' \| 'delivered'` | no | If present, must be one of the three known order statuses. |
| `complete` | `boolean` | no | Passed through as-is if present. |

**Outcome mapping**: 200 → placed `Order`. 404 (the referenced `petId` does not exist) → `not_found` structured error with a generic `'resource'` label (research.md §4), since the API's own error detail already names the missing pet. 400/validation failure (API-side) → `validation` structured error. Missing/invalid `petId`, missing/non-positive `quantity`, or an unrecognized `status` client-side → `validation` structured error before any call is made.

## GetOrderByIdInput (new — `mcp/store/dto/get-order-by-id.input.ts`)

| Field | Type | Required | Validation |
|---|---|---|---|
| `orderId` | `number` | yes | Must be present and a valid integer. |

**Outcome mapping**: 200 → matching `Order`. 404 → `not_found` structured error, labeled `'order'`. Missing/invalid `orderId` client-side → `validation` structured error before any call is made.

## DeleteOrderInput (new — `mcp/store/dto/delete-order.input.ts`)

| Field | Type | Required | Validation |
|---|---|---|---|
| `orderId` | `number` | yes | Must be present and a valid integer. |

**Outcome mapping**: 200 → deletion confirmation (no body from the API; tool returns a small success acknowledgment, e.g. `{ orderId, deleted: true }`). 404 → `not_found` structured error, labeled `'order'` — idempotent-looking double-cancels report `not_found` on the second call, not a false success. Missing/invalid `orderId` client-side → `validation` structured error before any call is made.

## get_inventory (no input class)

Takes no arguments. Success output is the API's `Record<string, number>` response body, returned directly (research.md §5) — no wrapper object needed since it is already a JSON object, not an array.

## ErrorCategory (unchanged — already added in `006-mcp-pet-tools`)

| Value | Meaning | `isRetryable` |
|---|---|---|
| `validation` | Bad input shape, or a non-404/non-5xx rejection from the API. | `false` |
| `not_found` | The identified resource does not exist (404 from the API). | `false` |
| `transient` | 5xx from the API, or the API was unreachable. | `true` |
| `permanent` | An unexpected, non-HTTP failure. | `false` |

**Shared module change**: `mcp/http/error-mapper.ts#throwApiCallError` gains a `resourceLabel: string` parameter used in its `not_found`/`permanent` message text (research.md §4). No change to `tool-error.ts`'s `ErrorCategory` union, `StructuredToolErrorBody`, or `ToolErrorContent` shapes — only the message-building logic and its call sites change.
