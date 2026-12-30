# Phase 1 Data Model: Complete the Pet Tool Set (`mcp/pet` — `PetService`)

No new persistent entities — `packages/mcp` holds no database (Principle III). This document describes the shapes each tool's input class and return value take, all derived from the already-generated `components['schemas']['Pet']` in `packages/mcp/mcp/http/types.generated.ts` (itself generated from `packages/api/swagger/openapi_pet_store.json`), plus the one shared-module addition (`not_found` error category).

## Pet (existing, reused — not redefined)

Already modeled by `components['schemas']['Pet']` and consumed as-is by every tool below:

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | `number` | server-assigned | Present on existing pets; absent before creation. |
| `name` | `string` | yes | Non-empty. |
| `category` | `{ name: string }` | no | Mirrors existing `CreatePetCategoryInput` shape. |
| `photoUrls` | `string[]` | yes | At least one non-empty entry. |
| `tags` | `{ name: string }[]` | no | Mirrors existing `CreatePetTagInput` shape. |
| `status` | `'available' \| 'pending' \| 'sold'` | no | Defaults to `available` server-side if omitted on create; required-to-carry-through on update since update is a full replace. |

## UpdatePetInput (new — `mcp/pet/dto/update-pet.input.ts`)

Full-record replace input for `PUT /pet`.

| Field | Type | Required | Validation |
|---|---|---|---|
| `id` | `number` | yes | Must be present; identifies the pet to replace. |
| `name` | `string` | yes | Non-empty (same rule as `create_pet`). |
| `photoUrls` | `string[]` | yes | At least one non-empty entry (same rule as `create_pet`). |
| `category` | `CreatePetCategoryInput` | no | Reuses the existing type from `create-pet.input.ts`. |
| `tags` | `CreatePetTagInput[]` | no | Reuses the existing type from `create-pet.input.ts`. |
| `status` | `'available' \| 'pending' \| 'sold'` | no | Same enum as `create_pet`. |

**Outcome mapping**: 200 → updated `Pet`. 404 → `not_found` structured error. 400/validation failure (API-side) → `validation` structured error. Missing `id`/`name`/`photoUrls` client-side → `validation` structured error before any call is made.

## GetPetByIdInput (new — `mcp/pet/dto/get-pet-by-id.input.ts`)

| Field | Type | Required | Validation |
|---|---|---|---|
| `petId` | `number` | yes | Must be present and a valid integer. |

**Outcome mapping**: 200 → matching `Pet`. 404 → `not_found` structured error. Missing/invalid `petId` client-side → `validation` structured error before any call is made.

## FindPetsByStatusInput (new — `mcp/pet/dto/find-pets-by-status.input.ts`)

| Field | Type | Required | Validation |
|---|---|---|---|
| `status` | `('available' \| 'pending' \| 'sold')[]` | yes | At least one value; every value must be one of the three known statuses. |

**Outcome mapping**: 200 → `{ pets: Pet[] }` (`pets` possibly empty). Unrecognized status value client-side → `validation` structured error before any call is made (research.md §5). No `not_found` case — a non-matching filter is a valid empty result, not an error. The result is wrapped in an object rather than returned as a bare array because the MCP protocol's `structuredContent` must be a JSON object (see `ErrorCategory` note below and research.md §7).

## FindPetsByTagsInput (new — `mcp/pet/dto/find-pets-by-tags.input.ts`)

| Field | Type | Required | Validation |
|---|---|---|---|
| `tags` | `string[]` | yes | At least one non-empty entry. |

**Outcome mapping**: 200 → `{ pets: Pet[] }` (`pets` possibly empty). Empty `tags` client-side → `validation` structured error before any call is made (research.md §6). No `not_found` case — a non-matching filter is a valid empty result, not an error. Wrapped in an object for the same `structuredContent` reason as `find_pets_by_status` (research.md §7).

## DeletePetInput (new — `mcp/pet/dto/delete-pet.input.ts`)

| Field | Type | Required | Validation |
|---|---|---|---|
| `petId` | `number` | yes | Must be present and a valid integer. |

**Outcome mapping**: 200 → deletion confirmation (no body from the API; tool returns a small success acknowledgment, e.g. `{ petId, deleted: true }`). 404 → `not_found` structured error — idempotent-looking double-deletes report `not_found` on the second call, not a false success. Missing/invalid `petId` client-side → `validation` structured error before any call is made.

## ErrorCategory (updated — `mcp/http/tool-error.ts`)

| Value | Meaning | `isRetryable` |
|---|---|---|
| `validation` (existing) | Bad input shape, or a non-404/non-5xx rejection from the API. | `false` |
| `not_found` (**new**) | The identified pet does not exist (404 from the API). | `false` |
| `transient` (existing) | 5xx from the API, or the API was unreachable. | `true` |
| `permanent` (existing) | An unexpected, non-HTTP failure. | `false` |

No other shared types change; `StructuredToolErrorBody` and `ToolErrorContent` keep their existing shape, just with the widened `errorCategory` union.
