# Phase 0 Research: Tools — Store (`mcp/store` — `StoreService`)

No items in the plan's Technical Context were marked `NEEDS CLARIFICATION` — this feature extends an already-scaffolded package (`005-mcp-create-pet-tool`, `006-mcp-pet-tools`) using the same stack, conventions, and generated types. The research below confirms the concrete implementation questions the spec left to this phase, by reading the existing `packages/mcp` and `packages/api` source rather than guessing.

## 1. Are the four operations already present in the generated API types?

- **Decision**: Yes — use the existing `packages/mcp/mcp/http/types.generated.ts` as-is; no `npm run codegen` re-run is needed for this feature.
- **Rationale**: `operations['getInventory']`, `operations['placeOrder']`, `operations['getOrderById']`, and `operations['deleteOrder']` are all already generated in that file (confirmed by inspection), along with `components['schemas']['Order']`, because `openapi-typescript` generated the full contract up front during `005-mcp-create-pet-tool`, not just the pet-relevant slice.
- **Alternatives considered**: Re-running codegen defensively — rejected as unnecessary churn; the contract (`packages/api/swagger/openapi_pet_store.json`) has not changed since it was last generated.

## 2. What does `place_order` actually require, and how does the real API reject a bad `petId`?

- **Decision**: `place_order` calls `POST /store/order` with `petId` (required integer), `quantity` (required integer, ≥1), and optional `shipDate`/`status`/`complete`. Reject the request client-side if `petId` is missing/not an integer or `quantity` is missing/not a positive integer, before calling the API. If `status` is supplied, validate it against the known order-status set before calling the API.
- **Rationale**: `packages/api/src/store/dto/place-order.dto.ts` (`PlaceOrderDto`) requires exactly `petId` (`@IsInt()`) and `quantity` (`@IsInt() @Min(1)`), with `shipDate`/`status`/`complete` optional and `status` constrained to `@IsIn(['placed', 'approved', 'delivered'])` — confirming the spec's FR-004 validation rule and giving the exact known-status set for the optional field. `packages/api/src/store/store.service.ts#placeOrder` catches a Postgres foreign-key violation (`23503`) when `petId` doesn't reference a real pet and re-throws it as `NotFoundException('Pet {petId} not found')` (HTTP 404) — so an unrecognized `petId` surfaces as a 404, not a 400.
- **Alternatives considered**: Treating any non-2xx from `place_order` as a generic `validation` error — rejected; the 404-for-bad-`petId` case is real and distinct from a malformed request, and mapping it correctly (research item 4 below) gives the caller the clearer `not_found` category FR-005 calls for.

## 3. What do `get_order_by_id` and `delete_order` require, and how does "not found" surface?

- **Decision**: Both accept a single `orderId` (integer, required), validated client-side before calling the API. `packages/api/src/store/store.service.ts#getById`/`#delete` both throw `NotFoundException('Order {id} not found')` (HTTP 404) when no matching order exists; `delete` is a hard removal (`DELETE /store/order/{orderId}`) with a `204`/empty-body success response, matching `delete_pet`'s existing shape.
- **Rationale**: Confirmed by reading `packages/api/src/store/store.service.ts` and `store.controller.ts` directly — both operations use `ParseIntPipe` on the route param (rejecting a non-integer `orderId` with a 400 before the service even runs) and both repository-backed lookups (`store.repository.ts`) return `undefined`/`false` on a miss, which the service turns into the same `NotFoundException`.
- **Alternatives considered**: None — this directly mirrors `get_pet_by_id`/`delete_pet`'s already-shipped pattern from `006-mcp-pet-tools`, so no new approach needed.

## 4. How should the shared error mapper report a 404 for `place_order`, `get_order_by_id`, and `delete_order` without hardcoding "pet"?

- **Decision**: Generalize `mcp/http/error-mapper.ts#throwApiCallError` to accept a `resourceLabel` parameter (e.g. `'pet'`, `'order'`, or `'resource'`) used in its `not_found` and unexpected-`permanent`-error message text, instead of the hardcoded `'pet'` string left over from `create_pet`. Update `mcp/pet/index.ts`'s existing call sites to pass `'pet'` explicitly (no behavior change there). The new `mcp/store/index.ts` passes `'order'` for `get_order_by_id`/`delete_order` (the 404 there always means the order itself is missing), and a generic `'resource'` for `place_order` (its 404 means the *referenced pet* is missing, not the order — and the API's own error detail, already included in the mapped message, names exactly which one).
- **Rationale**: The `ErrorCategory` union itself (`validation | not_found | transient | permanent`) already covers this case — `not_found` was added in `006-mcp-pet-tools` — so no change to `tool-error.ts` is needed, only to the message wording `error-mapper.ts` builds. `packages/mcp/test/pet.service.spec.ts` only asserts `errorCategory` values, never the exact message string, so this wording change is safe without touching any existing pet test.
- **Alternatives considered**: Duplicating `throwApiCallError` into a store-specific copy — rejected as unnecessary duplication of the same 4xx/5xx/network-failure branching logic, which the project's conventions (single shared Axios instance, single error-mapping path) argue against. Leaving the message hardcoded to "pet" for order errors too — rejected as confusing/incorrect wording for a caller reading the human-readable `message` field.

## 5. Does `get_inventory` need an object wrapper for `structuredContent`, like `find_pets_by_status`/`find_pets_by_tags` did?

- **Decision**: No — `GET /store/inventory` already returns a JSON object (`Record<string, number>`, e.g. `{ available: 3, pending: 1, sold: 7 }`), so `get_inventory` can return the API's response body directly as `structuredContent` without any wrapping.
- **Rationale**: The MCP protocol constraint discovered in `006-mcp-pet-tools` research (§7) — `structuredContent` must be a JSON object, not a bare array — only applies to tools whose success payload is an array. `getInventory`'s generated response type (`operations['getInventory']['responses']['200']['content']['application/json']`) is already `{ [key: string]: number }`, an object, so no transformation is needed here.
- **Alternatives considered**: Wrapping it anyway for consistency (e.g. `{ inventory: {...} }`) — rejected as unnecessary indirection; the raw map is already the clearest possible shape for "counts by status," and no protocol constraint forces a wrapper.

## 6. Should `place_order` validate the optional `status` against the known order-status enum client-side?

- **Decision**: Yes — if `status` is supplied, validate it is one of `placed` / `approved` / `delivered` before calling the API, rejecting with a structured `validation` error naming the valid values if not.
- **Rationale**: `PlaceOrderDto`'s `@IsIn(['placed', 'approved', 'delivered'])` means the real API does reject an unrecognized `status` with a 400 — but, mirroring `find_pets_by_status`'s existing defensive-validation pattern (`006-mcp-pet-tools` research §5), catching it client-side first gives a clearer, tool-specific message before any round trip, consistent with how this package already treats enum inputs.
- **Alternatives considered**: Relying solely on the API's own 400 — rejected only as the *first* line of defense; the mapped generic `validation` error is still the correct fallback if client-side validation is ever bypassed, so no behavior is lost by adding the earlier check.

**Output**: All open implementation questions are resolved; no `NEEDS CLARIFICATION` markers remain.
