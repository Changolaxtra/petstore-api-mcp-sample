# Tasks: Prompts & Resources — Inventory

**Input**: Design documents from `/specs/008-mcp-prompts-resources/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/prompts-resources.md, quickstart.md

**Tests**: Not explicitly requested as TDD in the feature spec, but `packages/mcp/CLAUDE.md` already documents "unit test each tool/service with the Axios client mocked" as a standing package convention, and `005-mcp-create-pet-tool`/`006-mcp-pet-tools`/`007-mcp-store-tools` already established this pattern for `@Tool`s — unit test tasks are included below for the new `@Prompt`/`@Resource` methods too, not as a new ask.

**Organization**: Tasks are grouped by user story (from `spec.md`: US1 = P1 stock-health prompt, US2 = P2 inventory-snapshot resource, US3 = P3 pet-status-values resource) to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Paths below are project-relative

## Path Conventions

This feature only touches the existing `packages/mcp/` package (no new package, no new service file, no new DTOs — see `plan.md`'s Project Structure): updates to `packages/mcp/mcp/store/index.ts` and `packages/mcp/mcp/pet/index.ts`, a small shared-module change in `packages/mcp/mcp/http/error-mapper.ts`, and updates to `packages/mcp/test/store.service.spec.ts` and `packages/mcp/test/pet.service.spec.ts`.

---

## Phase 1: Foundational (Blocking Prerequisites)

**Purpose**: Give `error-mapper.ts` a plain-message error path for the new `@Prompt`/`@Resource` primitives, since LeanMCP's prompt/resource request handlers don't preserve the JSON-structured-error convention the existing `@Tool`s use (research.md §2, data-model.md's "Shared module change" section).

**⚠️ CRITICAL**: US1 (`inventory_health_check`) and US2 (`inventory_snapshot`) cannot report a clear error on a Pet Store failure until this phase is complete. US3 (`pet_status_values`) has no error path at all (research.md §5) and does not depend on this phase.

- [X] T001 Extract the existing 404/5xx/network/unexpected-error branching in `throwApiCallError` (`packages/mcp/mcp/http/error-mapper.ts`) into an internal pure function `buildApiErrorDetails(error, resourceLabel)` returning `{ errorCategory, isRetryable, message }`; reimplement `throwApiCallError` to call it and pass the result into `throwStructuredError` (no change to its external signature/behavior); add a new exported `throwPlainApiError(error, resourceLabel)` that calls `buildApiErrorDetails` and throws a plain `Error(details.message)` — per `data-model.md`'s "Shared module change" section and `research.md` §2
- [X] T002 Run `packages/mcp/test/pet.service.spec.ts` and `packages/mcp/test/store.service.spec.ts` to confirm every existing `@Tool` test (which asserts `errorCategory`/structured-body shape, not implementation) still passes unchanged after T001's refactor (depends on T001) — ran `npm test --workspace packages/mcp`: 43/43 passed, both suites green

**Checkpoint**: `error-mapper.ts` has both a structured (`@Tool`) and plain-message (`@Prompt`/`@Resource`) error path, with no behavior change for any existing tool — ready for the new primitives to use `throwPlainApiError`.

---

## Phase 2: User Story 1 - Get a guided stock health read instead of raw counts (Priority: P1) 🎯 MVP

**Goal**: Invoking the `inventory_health_check` prompt returns an interpreted stock-health answer — counts per status, explicit low-stock call-outs, and an overall verdict — computed from live inventory data.

**Independent Test**: With the tool server connected to a client that supports prompts, invoke `inventory_health_check` with no arguments and confirm the response states current per-status counts and flags any status at or below the low-stock threshold, or states stock is healthy if none are (`quickstart.md` step 2).

### Implementation for User Story 1

- [X] T003 [US1] In `packages/mcp/mcp/store/index.ts`: extract `get_inventory`'s existing `apiClient.get<Inventory>('/store/inventory')` call into a shared private async function (e.g. `fetchInventory()`) that returns the raw `Inventory` record or rethrows the raw error, and have `get_inventory` call it (no behavior change to `get_inventory` itself); add a `LOW_STOCK_THRESHOLD = 5` constant; implement `inventory_health_check` as a new `@Prompt({ description: ... })` method with no input that calls `fetchInventory()`, builds a `{ messages: [{ role: 'user', content: { type: 'text', text } }] }` result stating every status's count and explicitly naming any status with a count `<= LOW_STOCK_THRESHOLD` (inclusive boundary) or an overall "healthy" verdict if none, and on a failed fetch calls `throwPlainApiError(error, 'inventory')` (depends on T001; `data-model.md`'s Stock Health Assessment section, `contracts/prompts-resources.md`'s `inventory_health_check` contract, `research.md` §1, §3, §4)
- [X] T004 [P] [US1] Unit tests for `inventory_health_check` in `packages/mcp/test/store.service.spec.ts`: all-statuses-healthy message, at-least-one-status-flagged message (including a status whose count sits exactly at the threshold, per spec.md's Edge Cases), and a thrown plain `Error` with a clear message on a transient/5xx/network failure (depends on T003)
- [X] T005 [US1] Manually verify `inventory_health_check` using MCP Inspector, following `quickstart.md` step 2 (depends on T003) — verified via direct JSON-RPC `prompts/get` against the running Docker Compose stack as part of the T014 pass

**Checkpoint**: `inventory_health_check` is discoverable and callable end-to-end — demoable as the first non-`@Tool` MCP primitive in this package.

---

## Phase 3: User Story 2 - Attach a live inventory snapshot as background context (Priority: P2)

**Goal**: Reading the `inventory-snapshot` resource returns the current per-status pet counts, live on every read, with no explicit tool call.

**Independent Test**: Without invoking any prompt or tool, read `petstore://inventory-snapshot` directly and confirm its content matches the Pet Store system's current per-status counts (`quickstart.md` step 3).

### Implementation for User Story 2

- [X] T006 [US2] Implement `inventory_snapshot` as a new `@Resource({ description: ..., mimeType: 'application/json', uri: 'petstore://inventory-snapshot' })` method on `StoreService` in `packages/mcp/mcp/store/index.ts`: no input, call the shared `fetchInventory()` helper from T003 and return the raw `Inventory` record directly (so its JSON content matches `get_inventory`'s output exactly), and on a failed fetch call `throwPlainApiError(error, 'inventory')` (depends on T001, T003; `data-model.md`'s `inventory_snapshot` section, `contracts/prompts-resources.md`'s `inventory-snapshot` contract, `research.md` §3, §4)
- [X] T007 [P] [US2] Unit tests for `inventory_snapshot` in `packages/mcp/test/store.service.spec.ts`: success returning the current status-to-count map (matching what `get_inventory` would return for the same mocked data), and a thrown plain `Error` with a clear message on a transient/5xx/network failure (depends on T006)
- [X] T008 [US2] Manually verify `inventory_snapshot` using MCP Inspector — confirm two reads straddling an inventory change both reflect current data (no caching lag) — following `quickstart.md` step 3 (depends on T006) — verified via direct JSON-RPC `resources/read` against the running Docker Compose stack as part of the T014 pass

**Checkpoint**: `inventory_snapshot` works end-to-end alongside US1's `inventory_health_check`.

---

## Phase 4: User Story 3 - Ground pet status values without guessing (Priority: P3)

**Goal**: Reading the `pet-status-values` resource returns the exact, static set of valid pet status values, with no dependency on the Pet Store system.

**Independent Test**: Read `petstore://pet-status-values` directly, independent of any other capability, and confirm it returns exactly `available`, `pending`, `sold` (`quickstart.md` step 4).

### Implementation for User Story 3

- [X] T009 [US3] Implement `pet_status_values` as a new `@Resource({ description: ..., mimeType: 'application/json', uri: 'petstore://pet-status-values' })` method on `PetService` in `packages/mcp/mcp/pet/index.ts`: no input, no `async`, no API call — return `{ values: KNOWN_PET_STATUSES }` using the constant already defined in that file (`data-model.md`'s `pet_status_values` section, `contracts/prompts-resources.md`'s `pet-status-values` contract, `research.md` §4, §5) — does not depend on Phase 1 (T001/T002), since this resource has no error path
- [X] T010 [P] [US3] Unit tests for `pet_status_values` in `packages/mcp/test/pet.service.spec.ts`: returns exactly `{ values: ['available', 'pending', 'sold'] }`, identically across repeated calls, with the `apiClient` mock untouched/unasserted (confirming no network call is made) (depends on T009)
- [X] T011 [US3] Manually verify `pet_status_values` using MCP Inspector, following `quickstart.md` step 4 (depends on T009) — verified via direct JSON-RPC `resources/read` against the running Docker Compose stack as part of the T014 pass

**Checkpoint**: All three new primitives (`inventory_health_check`, `inventory-snapshot`, `pet-status-values`) are independently functional, alongside the existing pet/store tools.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Final checks spanning all three stories, and closing out the completed board.md items.

- [X] T012 [P] Run `npm run lint` and `npm run format` at the repo root and fix any findings in `packages/mcp`, confirming the updated files conform to the shared root ESLint/Prettier config without a forked configuration — `npm run lint` clean; `npm run format` flagged pre-existing, out-of-scope warnings across unrelated `specs/*.md` files (present since `002-user-api-key-auth`, not introduced here) plus one formatting issue in the new `store.service.spec.ts` tests, fixed via `prettier --write`; all `packages/mcp` files now pass `prettier --check`
- [X] T013 Confirm every pre-existing test in `packages/mcp/test/pet.service.spec.ts` and `packages/mcp/test/store.service.spec.ts` still passes unchanged alongside the new tests added in T004, T007, T010 (depends on T002, T004, T007, T010) — `npm test --workspace packages/mcp`: 51/51 passed (43 pre-existing + 8 new), re-confirmed after the Prettier auto-fix
- [X] T014 Run the full `quickstart.md` validation end-to-end against the Docker Compose stack (steps 1–5, including the step-5 Pet-Store-unreachable check against `inventory_health_check`/`inventory-snapshot`, and confirming `pet-status-values` is unaffected), confirming every Success Criteria mapping in `spec.md` holds (depends on T003, T006, T009 and all prior tasks) — ran `docker compose up -d --build`; confirmed `prompts/list`/`resources/list` show all 3 new primitives; exercised `prompts/get inventory_health_check` and `resources/read` for both new resources via direct JSON-RPC against `http://localhost:3001/mcp` (stateless transport, no session handshake needed); confirmed `inventory_health_check`/`inventory-snapshot` reflect a live inventory change (created/deleted test pets) with no caching lag; stopped `api` and confirmed both API-backed primitives fail with a clear JSON-RPC error (`Failed to get prompt .../Failed to read resource ...: Could not reach the Pet Store API...`) while `pet-status-values` kept succeeding unaffected; restarted `api` and confirmed both recovered without restarting `mcp`; cleaned up test pets (inventory restored to its original `{pending: 1, available: 2}`) and brought the stack down
- [X] T015 Update `board.md`: move `inventory_health_check` (Prompt), `inventory-snapshot` (Resource), and `pet-status-values` (Resource) out of "Backlog" into "Done" (checked off, each tagged `spec 008-mcp-prompts-resources`); leave `customer_account_summary` in "Backlog" under "Prompts" (per `spec.md`'s Assumptions — it is explicitly deferred, not part of this feature) (depends on T014)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Foundational (Phase 1)**: No dependencies — can start immediately. BLOCKS a correct clear-error outcome for US1's `inventory_health_check` and US2's `inventory_snapshot`.
- **User Stories (Phase 2–4)**: US1 and US2 depend on Foundational phase completion (and, for US2, on US1's T003 having extracted the shared `fetchInventory()` helper). US3 has no dependency on Foundational or on US1/US2 at all. Each story is independently testable per its own Independent Test above.
- **Polish (Phase 5)**: Depends on all three user stories being complete.

### Within Each User Story

- The shared `fetchInventory()` extraction (T003) happens once, as part of US1, and is reused by US2 (T006) rather than duplicated.
- `@Prompt`/`@Resource` method implementation before its unit tests and before manual Inspector verification.
- Unit tests may be written alongside (not strictly before) implementation, since no TDD approach was requested.

### Parallel Opportunities

- Foundational: T001 and T002 are sequential — T002 cannot confirm existing tests pass until T001's refactor exists.
- US3 (T009–T011) has no dependency on Phase 1 or on US1/US2 and can run fully in parallel with them from the start.
- US1 and US2 both touch `mcp/store/index.ts` and `test/store.service.spec.ts`, so T006 is sequenced after T003 (it reuses `fetchInventory()`) rather than run in parallel with it; T004 and T007 (different test cases, same file) are likewise sequential with each other for the same file-conflict reason noted in `007-mcp-store-tools`'s tasks, though either can run in parallel with US3's T010 (different file: `pet.service.spec.ts`).
- T012 (lint/format) has no code dependency and can run anytime after any implementation task lands.

---

## Parallel Example: User Story 3 alongside User Story 1

```bash
# US3 has no dependency on Foundational or US1/US2 and can start immediately, in parallel with T001:
Task: "Implement pet_status_values (@Resource) on PetService in packages/mcp/mcp/pet/index.ts"
Task: "Extract buildApiErrorDetails/throwPlainApiError in packages/mcp/mcp/http/error-mapper.ts"
```

## Parallel Example: Tests across stories (different files)

```bash
# Once their respective implementation tasks land, these touch different spec files and can run in parallel:
Task: "Unit tests for inventory_health_check in packages/mcp/test/store.service.spec.ts"
Task: "Unit tests for pet_status_values in packages/mcp/test/pet.service.spec.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Foundational (gives `inventory_health_check` a clear-error path; cheap and low-risk).
2. Complete Phase 2: User Story 1.
3. **STOP and VALIDATE**: confirm `inventory_health_check` is discoverable and callable via MCP Inspector (`quickstart.md` step 2).
4. Deploy/demo if ready — a guided stock-health read is already a complete, usable increment on top of the existing Store tools.

### Incremental Delivery

1. Foundational → plain-message error path exists for prompts/resources.
2. Add User Story 1 → agents can get an interpreted stock-health read (MVP for this feature).
3. Add User Story 2 → inventory is attachable as live background context without a tool call.
4. Add User Story 3 → pet status values are groundable without guessing (can land anytime, even before Foundational).
5. Polish → lint/format clean, full quickstart validated, `board.md` updated to Done (except the still-deferred `customer_account_summary`).

---

## Notes

- `[P]` tasks touch different files with no completed-task dependency between them; tasks against the shared `mcp/store/index.ts` or `test/store.service.spec.ts` files are intentionally left unmarked even within the same story, since those files are shared across this feature's primitives.
- Commit after each task or logical group.
- Stop at any checkpoint to validate a story independently before moving to the next.
- T015 (closing out `board.md`) is deliberately last and deliberately partial — per this project's board-driven workflow (see `007-mcp-store-tools`'s tasks.md precedent), only the items actually implemented here move to "Done"; `customer_account_summary` stays in "Backlog" since it was explicitly deferred during `/speckit-specify` (spec.md Assumptions) and is not touched by this feature.
