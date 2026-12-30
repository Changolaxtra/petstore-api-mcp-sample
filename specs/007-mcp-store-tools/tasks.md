# Tasks: Tools — Store (`mcp/store` — `StoreService`)

**Input**: Design documents from `/specs/007-mcp-store-tools/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/store-tools.md, quickstart.md

**Tests**: Not explicitly requested as TDD in the feature spec, but `packages/mcp/CLAUDE.md` already documents "unit test each tool/service with the Axios client mocked" as a standing package convention, and `005-mcp-create-pet-tool`/`006-mcp-pet-tools` already established this pattern — unit test tasks are included below to satisfy that existing convention, not as a new ask.

**Organization**: Tasks are grouped by user story (from `spec.md`: US1 = P1 inventory, US2 = P2 place order, US3 = P3 order lookup/cancellation) to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Paths below are project-relative

## Path Conventions

This feature only touches the existing `packages/mcp/` package (no new package, no compose/env changes — see `plan.md`'s Project Structure): a new `packages/mcp/mcp/store/index.ts` (new `StoreService`), new DTO files under `packages/mcp/mcp/store/dto/`, a small shared-module change in `packages/mcp/mcp/http/error-mapper.ts`, and a new `packages/mcp/test/store.service.spec.ts`.

---

## Phase 1: Foundational (Blocking Prerequisites)

**Purpose**: Generalize the shared error mapper so `StoreService`'s order/pet-reference "not found" cases get a correctly-worded message instead of the hardcoded `"pet"` string left over from `PetService`. No separate Setup phase is needed — this feature extends the package already scaffolded in `005-mcp-create-pet-tool`/`006-mcp-pet-tools`, with no new dependencies, services, or env vars (`plan.md` Technical Context).

**⚠️ CRITICAL**: US2 (`place_order`) and US3 (`get_order_by_id`, `delete_order`) cannot report a correct "not found" outcome until this phase is complete. US1 (`get_inventory`) has no "not found" case and does not strictly depend on this phase, but is sequenced after it for a single, consistent error-mapper signature across the whole feature.

- [X] T001 Add a `resourceLabel: string` parameter to `throwApiCallError` in `packages/mcp/mcp/http/error-mapper.ts`, using it in the `not_found` and `permanent`-fallback message text instead of the hardcoded `"pet"` string, per `data-model.md`'s `ErrorCategory` section and `research.md` §4 (no change to the `ErrorCategory` union itself in `tool-error.ts`)
- [X] T002 Update every existing call site in `packages/mcp/mcp/pet/index.ts` to pass `resourceLabel: 'pet'` explicitly to `throwApiCallError`, and run `packages/mcp/test/pet.service.spec.ts` to confirm all existing assertions (which check `errorCategory`, not exact message text) still pass unchanged (depends on T001; `research.md` §4)

**Checkpoint**: `throwApiCallError` has a generalized, resource-aware signature with no behavior change for `PetService` — ready for `StoreService`'s tools to pass their own resource labels.

---

## Phase 2: User Story 1 - Check stock health on an agent's behalf (Priority: P1) 🎯 MVP

**Goal**: An agent can report current pet inventory counts by status, reflecting the current state of the Pet Store system.

**Independent Test**: With the tool server connected to an agent, ask it for current inventory counts by status; confirm the reported counts match the real state of the Pet Store system (`quickstart.md` step 2).

### Implementation for User Story 1

- [X] T003 [US1] Create the `StoreService` class in `packages/mcp/mcp/store/index.ts` and implement `get_inventory` as its first `@Tool` method: no input class, call `GET /store/inventory` via the shared `apiClient`, and return the response body (`Record<string, number>`) directly as `structuredContent` with no wrapper object, mapping any failure through `throwApiCallError` with `resourceLabel: 'inventory'` (depends on T001; `data-model.md`'s `get_inventory` section, `contracts/store-tools.md`'s `get_inventory` contract, `research.md` §5)
- [X] T004 [US1] Unit tests for `get_inventory` (success returning a status-to-count map, including a status with a count of `0`; `transient` for a 5xx/network failure) in `packages/mcp/test/store.service.spec.ts` (depends on T003)
- [X] T005 [US1] Manually verify `get_inventory` using MCP Inspector, following `quickstart.md` step 2 (depends on T003) — verified via direct `tools/call` against the running Docker Compose stack as part of the T019 pass

**Checkpoint**: `get_inventory` is discoverable and callable end-to-end — demoable as the first `StoreService` tool.

---

## Phase 3: User Story 2 - Place an order for a pet through an agent (Priority: P2)

**Goal**: An agent can submit an order for a pet (pet id + quantity, with optional ship date/status/completion) and have the Pet Store system create and return that order.

**Independent Test**: With the tool server connected to an agent, ask it to place an order for a given pet and quantity, then verify (via a lookup) that the Pet Store system reflects the new order (`quickstart.md` step 3).

### Implementation for User Story 2

- [X] T006 [P] [US2] Create the `PlaceOrderInput` DTO (`petId` required number, `quantity` required number, `shipDate`/`status`/`complete` optional) with `@SchemaConstraint`-annotated fields in `packages/mcp/mcp/store/dto/place-order.input.ts`, per `data-model.md`'s `PlaceOrderInput` and `contracts/store-tools.md`'s `place_order` input schema
- [X] T007 [US2] Implement `place_order` as a new `@Tool` method on `StoreService` in `packages/mcp/mcp/store/index.ts`: validate `petId` is a present integer, `quantity` is a present positive integer, and — if supplied — `status` is one of `placed`/`approved`/`delivered`, all before calling the API; call `POST /store/order` with the submitted fields via `apiClient`; let `error-mapper.ts` surface a 404 (missing referenced pet) as `not_found` with `resourceLabel: 'resource'` since the error detail already names the missing pet (depends on T001, T006; `research.md` §2, §4, §6)
- [X] T008 [US2] Unit tests for `place_order` (success returning the placed `Order`; client-side validation rejecting a missing/invalid `petId`, a non-positive `quantity`, and an unrecognized `status`; `not_found` for a `petId` that does not reference an existing pet; `transient` for a 5xx/network failure) in `packages/mcp/test/store.service.spec.ts` (depends on T007)
- [X] T009 [US2] Manually verify the order-placement flow (including the invalid-input and non-existent-`petId` cases) using MCP Inspector, following `quickstart.md` step 3 (depends on T007) — verified via direct `tools/call` against the running Docker Compose stack as part of the T019 pass

**Checkpoint**: `place_order` works end-to-end alongside US1's `get_inventory`.

---

## Phase 4: User Story 3 - Check on and cancel an order through an agent (Priority: P3)

**Goal**: An agent can fetch an existing order's details by id, and cancel (delete) an order by id, with a repeated cancellation reported as "not found" rather than a false success.

**Independent Test**: With the tool server connected to an agent, ask it to fetch an existing order by id, then ask it to cancel that order, then confirm (via a lookup) that it is no longer found (`quickstart.md` step 4).

### Implementation for User Story 3

- [X] T010 [P] [US3] Create the `GetOrderByIdInput` DTO (`orderId`, required number) in `packages/mcp/mcp/store/dto/get-order-by-id.input.ts`, per `data-model.md`'s `GetOrderByIdInput` and `contracts/store-tools.md`'s `get_order_by_id` input schema
- [X] T011 [P] [US3] Create the `DeleteOrderInput` DTO (`orderId`, required number) in `packages/mcp/mcp/store/dto/delete-order.input.ts`, per `data-model.md`'s `DeleteOrderInput` and `contracts/store-tools.md`'s `delete_order` input schema
- [X] T012 [US3] Implement `get_order_by_id` as a new `@Tool` method on `StoreService` in `packages/mcp/mcp/store/index.ts`: validate `orderId` is present and a valid integer before calling the API, call `GET /store/order/{orderId}` via `apiClient`, and let `error-mapper.ts` surface a 404 as `not_found` with `resourceLabel: 'order'` (depends on T001, T010)
- [X] T013 [US3] Implement `delete_order` as a new `@Tool` method on `StoreService` in `packages/mcp/mcp/store/index.ts`: validate `orderId` is present and a valid integer before calling the API, call `DELETE /store/order/{orderId}` via `apiClient`, return an `{ orderId, deleted: true }` confirmation on success, and let `error-mapper.ts` surface a 404 (including on a repeated cancellation) as `not_found` with `resourceLabel: 'order'` (depends on T001, T011)
- [X] T014 [US3] Unit tests for `get_order_by_id` (success, `not_found` for a non-existent `orderId`, client-side validation for a missing/invalid `orderId`) in `packages/mcp/test/store.service.spec.ts` (depends on T012)
- [X] T015 [US3] Unit tests for `delete_order` (success, `not_found` for a non-existent/already-cancelled `orderId`, client-side validation for a missing/invalid `orderId`) in `packages/mcp/test/store.service.spec.ts` (depends on T013)
- [X] T016 [US3] Manually verify the lookup/cancellation flow, including cancelling twice in a row and confirming the second attempt reports `not_found`, using MCP Inspector, following `quickstart.md` step 4 (depends on T012, T013) — verified via direct `tools/call` against the running Docker Compose stack as part of the T019 pass

**Checkpoint**: All four new Store tools are independently functional, alongside the existing Pet tools.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Final checks spanning all three stories, and closing out the board item that tracked this feature.

- [X] T017 [P] Run `npm run lint` and `npm run format` at the repo root and fix any findings in `packages/mcp`, confirming the new files conform to the shared root ESLint/Prettier config without a forked configuration
- [X] T018 Confirm `packages/mcp/test/pet.service.spec.ts` still passes unchanged after the `error-mapper.ts` generalization, and that `packages/mcp/test/store.service.spec.ts` passes alongside it (depends on T001, T002, T004, T008, T014, T015)
- [X] T019 Run the full `quickstart.md` validation end-to-end against the Docker Compose stack (steps 1–5, including the step-5 Pet-Store-unreachable check against all four new tools), confirming every Success Criteria mapping in `spec.md` holds (depends on T001–T016) — ran `docker compose up -d --build`, exercised `tools/list` (all 4 tools discoverable) and `tools/call` for every success/validation/not_found/transient case via direct JSON-RPC against `http://localhost:3001/mcp`, confirmed `api` recovery without restarting `mcp`, cleaned up test data, and brought the stack back down
- [X] T020 Update `board.md`: move the four `Tools — Store` checklist items out of "Backlog" into "Done" (checked off, each tagged `spec 007-mcp-store-tools`), once T001–T019 are complete

---

## Dependencies & Execution Order

### Phase Dependencies

- **Foundational (Phase 1)**: No dependencies — can start immediately. BLOCKS a correct "not found" outcome for US2's `place_order` and US3's `get_order_by_id`/`delete_order`.
- **User Stories (Phase 2–4)**: All depend on Foundational phase completion. Each is independently testable per its own Independent Test above; US1's `get_inventory` doesn't need T001/T002's `not_found` labeling at all (it has no "not found" case) but is sequenced after Phase 1 for a single consistent error-mapper signature across the feature.
- **Polish (Phase 5)**: Depends on all three user stories being complete.

### Within Each User Story

- DTOs before the `@Tool` method that consumes them.
- `@Tool` method implementation before its unit tests and before manual Inspector verification.
- Unit tests may be written alongside (not strictly before) implementation, since no TDD approach was requested.

### Parallel Opportunities

- Foundational: T001 and T002 touch different files but are sequential — T002 cannot pass the new `resourceLabel` parameter until T001's signature change exists.
- US1: T003 has no DTO to parallelize against (no input class); it stands alone before T004/T005.
- US2 and US3 can proceed in parallel with each other (different DTO files, and both only need Phase 1), though each one's own tasks against `mcp/store/index.ts` and `test/store.service.spec.ts` are sequential internally for the same file-conflict reason noted in `006-mcp-pet-tools`'s tasks. Within US3, T010 and T011 (different DTO files) can run in parallel.
- T017 (lint/format) has no code dependency and can run anytime after any implementation task lands.

---

## Parallel Example: User Story 3

```bash
# Launch independent DTO tasks for User Story 3 together:
Task: "Create GetOrderByIdInput DTO in packages/mcp/mcp/store/dto/get-order-by-id.input.ts"
Task: "Create DeleteOrderInput DTO in packages/mcp/mcp/store/dto/delete-order.input.ts"
```

## Parallel Example: User Story 2 + User Story 3 (cross-story)

```bash
# Once Phase 1 is complete, these two stories' DTO tasks can run in parallel with each other:
Task: "Create PlaceOrderInput DTO in packages/mcp/mcp/store/dto/place-order.input.ts"
Task: "Create GetOrderByIdInput DTO in packages/mcp/mcp/store/dto/get-order-by-id.input.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Foundational (generalizes the shared error mapper; cheap and low-risk even though US1 doesn't strictly need it).
2. Complete Phase 2: User Story 1.
3. **STOP and VALIDATE**: confirm `get_inventory` is discoverable and callable via MCP Inspector (`quickstart.md` step 2).
4. Deploy/demo if ready — a stock-health answer is already a complete, usable increment on top of the existing Pet tools.

### Incremental Delivery

1. Foundational → generalized, resource-aware error mapper exists.
2. Add User Story 1 → agents can report inventory counts (MVP for this feature).
3. Add User Story 2 → agents can place an order for a pet.
4. Add User Story 3 → agents can look up and cancel an order.
5. Polish → lint/format clean, full quickstart validated, `board.md` updated to Done.

---

## Notes

- `[P]` tasks touch different files with no completed-task dependency between them; tasks against the shared `mcp/store/index.ts` or `test/store.service.spec.ts` files are intentionally left unmarked even within the same story, since those files are shared across this feature's tools.
- Commit after each task or logical group.
- Stop at any checkpoint to validate a story independently before moving to the next.
- T020 (closing out `board.md`) is deliberately last — per this project's board-driven workflow (see `006-mcp-pet-tools`'s tasks.md precedent), the board item should only move to "Done" once implementation is actually complete.
