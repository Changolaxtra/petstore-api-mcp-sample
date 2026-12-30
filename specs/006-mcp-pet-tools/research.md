# Phase 0 Research: Complete the Pet Tool Set (`mcp/pet` — `PetService`)

No items in the plan's Technical Context were marked `NEEDS CLARIFICATION` — this feature extends an already-scaffolded package (`005-mcp-create-pet-tool`) using the same stack, conventions, and generated types. The research below confirms the handful of concrete implementation questions the spec left to this phase, by reading the existing `packages/mcp` and `packages/api` source rather than guessing.

## 1. Are the five operations already present in the generated API types?

- **Decision**: Yes — use the existing `packages/mcp/mcp/http/types.generated.ts` as-is; no `npm run codegen` re-run is needed for this feature.
- **Rationale**: `operations['updatePet']`, `operations['getPetById']`, `operations['findPetsByStatus']`, `operations['findPetsByTags']`, and `operations['deletePet']` are all already generated in that file (confirmed by inspection), because `openapi-typescript` generated the full contract up front during `005-mcp-create-pet-tool`, not just the `create_pet`-relevant slice.
- **Alternatives considered**: Re-running codegen defensively — rejected as unnecessary churn; the contract (`packages/api/swagger/openapi_pet_store.json`) has not changed since it was last generated.

## 2. How does `find_pets_by_status` / `find_pets_by_tags` actually accept multiple values?

- **Decision**: Send a single comma-separated query string for `status` / `tags` (e.g. `status=available,pending`), matching what `packages/api`'s `FindPetsByStatusQueryDto` / `FindPetsByTagsQueryDto` (`packages/api/src/pet/dto/find-pets-query.dto.ts`) parse via their `splitCommaSeparated` transform.
- **Rationale**: The generated OpenAPI type for `findPetsByStatus`/`findPetsByTags` shows a single-value query parameter, but the real controller/service (`packages/api/src/pet/pet.controller.ts`, `pet.service.ts`) accept and split a comma-separated list into `string[]` before querying. Reading the actual Nest implementation (not just the generated type, which under-represents this) is the authoritative source here, consistent with this project's contract-first principle treating the OpenAPI file — not a lossy type-codegen artifact — as ground truth.
- **Alternatives considered**: Only ever sending one status/tag per call and requiring the agent to call the tool multiple times — rejected; the spec (FR-006, FR-008) explicitly requires accepting one or more values in a single call, and the API already supports it.

## 3. What does "update" mean against the real API, and what does it require?

- **Decision**: `update_pet` calls `PUT /pet` with the full `Pet`-shaped body (`id`, `name`, `photoUrls`, optional `category`/`tags`/`status`) — a full replace, not a patch. Reject the request client-side if `id`, `name`, or a non-empty `photoUrls` array is missing, before calling the API.
- **Rationale**: `packages/api/src/pet/dto/update-pet.dto.ts` (`UpdatePetDto`) requires exactly `id`, `name`, and `photoUrls` (min 1 entry), with `category`/`tags`/`status` optional — confirming the spec's assumption that update is a full-record replace. `packages/api/src/pet/pet.service.ts#update` throws `NotFoundException` (404) when the `id` doesn't match an existing pet, giving a clean "not found" signal to map.
- **Alternatives considered**: A form-style partial update (`POST /pet/{petId}` with `name`/`status` query params) exists in the API (`updatePetWithForm`) but is a different, narrower operation not named in the board item (`update_pet` is explicitly `PUT /pet`) — out of scope here.

## 4. How should "not found" be surfaced to the calling agent, given the existing error-mapping pattern?

- **Decision**: Add a `not_found` value to the shared `ErrorCategory` union (`mcp/http/tool-error.ts`) and have `mcp/http/error-mapper.ts#throwApiCallError` map a `404` response to `errorCategory: 'not_found'`, `isRetryable: false`, with a message naming the missing resource — distinct from the generic `validation` category used for other 4xx responses.
- **Rationale**: `create_pet` never hits a meaningful 404 (there's nothing to "not find" when creating), so the existing mapper only distinguishes `>=500` (`transient`) from everything else (`validation`). `get_pet_by_id`, `update_pet`, and `delete_pet` all have a real "no such pet" case that the spec (FR-004, FR-005, FR-010, edge cases) requires to be a *clear* outcome — conflating it with input-shape validation errors would blur a distinction the spec calls out explicitly (SC-004: "non-existent pet" is listed alongside, but separately from, invalid input). A dedicated category costs one small, additive change to a shared module and keeps every tool's error shape consistent.
- **Alternatives considered**: Reusing `errorCategory: 'validation'` for 404s and relying on the message text alone to convey "not found" — rejected because it makes the structured `errorCategory` field itself misleading for callers that branch on it programmatically, which defeats the purpose of having a typed category at all.

## 5. Should `find_pets_by_status` validate against the known status enum before calling the API?

- **Decision**: Yes — validate client-side that every given status is one of `available` / `pending` / `sold` before calling the API, rejecting with a structured `validation` error naming the valid values if not (FR-007).
- **Rationale**: The real API (`packages/api/src/pet/pet.service.ts#findByStatus` → `pet.repository.ts#findByStatus`) does not reject an unrecognized status value with a 400 — it simply returns no matches for a status that doesn't exist in the data, which would silently look like "zero available pets" rather than "you typo'd the status" to the calling agent. Client-side validation (mirroring `create_pet`'s existing defensive-validation pattern, justified by the same LeanMCP Streamable-HTTP input-gating gap noted in `mcp/pet/index.ts`) is needed to give the clear, explicit rejection the spec requires.
- **Alternatives considered**: Trusting the API's silent-empty-result behavior — rejected as it violates FR-007 and would produce confusing, hard-to-debug agent behavior.

## 6. Should `find_pets_by_tags` reject an empty tag list client-side?

- **Decision**: Yes — reject a request with zero tags before calling the API (FR-009), consistent with `packages/api`'s own `FindPetsByTagsQueryDto` which requires `@ArrayMinSize(1)`.
- **Rationale**: An empty `tags` array sent to the real API's `GET /pet/findByTags` would fail Nest's own validation pipe (400, "tags must contain at least 1 elements") — catching it client-side first gives a clearer, tool-specific message and avoids a round trip for an obviously-incomplete request, matching the project's existing pattern of defensive pre-validation in `create_pet`.
- **Alternatives considered**: Letting the API's 400 flow through the generic error mapper — rejected only as the *first* line of defense; the mapped generic 400 is still the correct fallback if client-side validation is ever bypassed, so no behavior is lost by adding the earlier check.

## 7. Can a tool return a bare array as its result?

- **Decision**: No — `find_pets_by_status` and `find_pets_by_tags` return `{ pets: Pet[] }`, not a bare `Pet[]`.
- **Rationale**: Discovered during live end-to-end verification against the running Docker Compose stack (not caught by unit tests, which mock the HTTP layer but not the MCP protocol envelope): the MCP TypeScript SDK's `CallToolResultSchema` types `structuredContent` as `z.record(z.string(), z.unknown())` — a JSON object — and LeanMCP sets `structuredContent` directly to whatever a tool method returns. Returning a bare array therefore fails the SDK's own response validation with `MCP error -32602: Invalid tools/call result ... expected record, received array`, even though the underlying API call succeeded. Wrapping the array in a small object (`{ pets: [...] }`) satisfies the protocol while keeping the wrapped array itself unchanged.
- **Alternatives considered**: Returning the array as a JSON-encoded string inside `content[0].text` only (skipping `structuredContent` entirely) — rejected; it would make this feature's two list tools behave inconsistently with the rest of `PetService`'s structured-output convention and lose the simpler object-handling available to callers.

**Output**: All open implementation questions are resolved; no `NEEDS CLARIFICATION` markers remain.
