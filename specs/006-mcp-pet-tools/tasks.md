# Tasks: Complete the Pet Tool Set (`mcp/pet` — `PetService`)

**Input**: Design documents from `/specs/006-mcp-pet-tools/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/pet-tools.md, quickstart.md

**Tests**: Not explicitly requested as TDD in the feature spec, but `packages/mcp/CLAUDE.md` already documents "unit test each tool/service with the Axios client mocked" as a standing package convention, and `005-mcp-create-pet-tool` already established this pattern for `create_pet` — unit test tasks are included below to satisfy that existing convention, not as a new ask.

**Organization**: Tasks are grouped by user story (from `spec.md`: US1 = P1 pet lookup, US2 = P2 update, US3 = P3 delete) to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Paths below are project-relative

## Path Conventions

This feature only touches the existing `packages/mcp/` package (no new package, no compose/env changes — see `plan.md`'s Project Structure): new DTO files under `packages/mcp/mcp/pet/dto/`, new `@Tool` methods added to the existing `packages/mcp/mcp/pet/index.ts`, a small shared-module change in `packages/mcp/mcp/http/`, and extended tests in `packages/mcp/test/pet.service.spec.ts`.

---

## Phase 1: Foundational (Blocking Prerequisites)

**Purpose**: The one shared-module change all three user stories below rely on for a clear "pet not found" outcome. No separate Setup phase is needed — this feature extends the package already scaffolded in `005-mcp-create-pet-tool`, with no new dependencies, services, or env vars (`plan.md` Technical Context).

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T001 [P] Add a `not_found` value to the `ErrorCategory` union in `packages/mcp/mcp/http/tool-error.ts`, per `data-model.md`'s `ErrorCategory` table
- [X] T002 Update `throwApiCallError` in `packages/mcp/mcp/http/error-mapper.ts` to map a `404` API response to `errorCategory: 'not_found'`, `isRetryable: false`, with a message naming the missing pet — keeping the existing `>=500` → `transient` and other-4xx → `validation` mappings unchanged (depends on T001; `research.md` §4)

**Checkpoint**: The shared `not_found` error category exists and is wired into the error mapper — ready for US1's `get_pet_by_id`, US2's `update_pet`, and US3's `delete_pet` to use it.

---

## Phase 2: User Story 1 - Look up pets on an agent's behalf (Priority: P1) 🎯 MVP

**Goal**: An agent can fetch a specific pet by id, and list pets filtered by status or by tag, all reflecting the current state of the Pet Store system.

**Independent Test**: With the tool server connected to an agent, ask it to fetch a specific pet by id, then list pets by status, then by tag; confirm each answer matches the real state of the Pet Store system (`quickstart.md` step 2).

### Implementation for User Story 1

- [X] T003 [P] [US1] Create the `GetPetByIdInput` DTO (`petId`, required number) with a `@SchemaConstraint`-annotated field in `packages/mcp/mcp/pet/dto/get-pet-by-id.input.ts`, per `data-model.md`'s `GetPetByIdInput` and `contracts/pet-tools.md`'s `get_pet_by_id` input schema
- [X] T004 [P] [US1] Create the `FindPetsByStatusInput` DTO (`status`, required array of `'available' | 'pending' | 'sold'`, min 1 entry) in `packages/mcp/mcp/pet/dto/find-pets-by-status.input.ts`, per `data-model.md`'s `FindPetsByStatusInput` and `contracts/pet-tools.md`'s `find_pets_by_status` input schema
- [X] T005 [P] [US1] Create the `FindPetsByTagsInput` DTO (`tags`, required string array, min 1 non-empty entry) in `packages/mcp/mcp/pet/dto/find-pets-by-tags.input.ts`, per `data-model.md`'s `FindPetsByTagsInput` and `contracts/pet-tools.md`'s `find_pets_by_tags` input schema
- [X] T006 [US1] Implement `get_pet_by_id` as a new `@Tool` method on `PetService` in `packages/mcp/mcp/pet/index.ts`: validate `petId` is present before calling the API, call `GET /pet/{petId}` via the shared `apiClient`, and let `error-mapper.ts` surface a 404 as `not_found` (depends on T002, T003)
- [X] T007 [US1] Implement `find_pets_by_status` as a new `@Tool` method on `PetService` in `packages/mcp/mcp/pet/index.ts`: validate every given status is one of the known enum values before calling the API (reject with a `validation` error naming the valid values otherwise), call `GET /pet/findByStatus` with a comma-joined `status` query value via `apiClient` (depends on T004; `research.md` §2, §5)
- [X] T008 [US1] Implement `find_pets_by_tags` as a new `@Tool` method on `PetService` in `packages/mcp/mcp/pet/index.ts`: validate at least one non-empty tag is given before calling the API, call `GET /pet/findByTags` with a comma-joined `tags` query value via `apiClient` (depends on T005; `research.md` §2, §6)
- [X] T009 [US1] Unit tests for `get_pet_by_id` (success, `not_found` for a non-existent id, client-side validation for a missing/invalid `petId`) in `packages/mcp/test/pet.service.spec.ts` (depends on T006)
- [X] T010 [US1] Unit tests for `find_pets_by_status` (success with one and with multiple statuses, client-side validation rejecting an unrecognized status, empty-array result for no matches) in `packages/mcp/test/pet.service.spec.ts` (depends on T007)
- [X] T011 [US1] Unit tests for `find_pets_by_tags` (success, client-side validation rejecting an empty tags list, empty-array result for no matches) in `packages/mcp/test/pet.service.spec.ts` (depends on T008)
- [X] T012 [US1] Manually verify the lookup flow (`get_pet_by_id`, `find_pets_by_status`, `find_pets_by_tags`, including the not-found/invalid-input cases) using MCP Inspector, following `quickstart.md` step 2 (depends on T006, T007, T008)

**Checkpoint**: `get_pet_by_id`, `find_pets_by_status`, and `find_pets_by_tags` are discoverable and callable end-to-end — demoable alongside the existing `create_pet`.

---

## Phase 3: User Story 2 - Update an existing pet's record through an agent (Priority: P2)

**Goal**: An agent can submit a full, corrected pet record for an existing pet and have the Pet Store system reflect the change.

**Independent Test**: With the tool server connected to an agent, ask it to update an existing pet's status or attributes, then verify (via a lookup) that the change is reflected (`quickstart.md` step 3).

### Implementation for User Story 2

- [X] T013 [P] [US2] Create the `UpdatePetInput` DTO (`id` and `name` and `photoUrls` required; `category`/`tags`/`status` optional, reusing `CreatePetCategoryInput`/`CreatePetTagInput` from `create-pet.input.ts`) in `packages/mcp/mcp/pet/dto/update-pet.input.ts`, per `data-model.md`'s `UpdatePetInput` and `contracts/pet-tools.md`'s `update_pet` input schema (its description must state that this replaces the full record)
- [X] T014 [US2] Implement `update_pet` as a new `@Tool` method on `PetService` in `packages/mcp/mcp/pet/index.ts`: validate `id`, non-empty `name`, and a non-empty `photoUrls` array before calling the API, call `PUT /pet` with the full submitted record via `apiClient`, and let `error-mapper.ts` surface a 404 as `not_found` (depends on T002, T013)
- [X] T015 [US2] Unit tests for `update_pet` (success full-record replace, `not_found` for a non-existent id, client-side validation for missing `id`/`name`/`photoUrls`, API 5xx/network mapped as `transient`) in `packages/mcp/test/pet.service.spec.ts` (depends on T014)
- [X] T016 [US2] Manually verify the update flow (update then re-fetch to confirm the change, plus the not-found and missing-field cases) using MCP Inspector, following `quickstart.md` step 3 (depends on T014)

**Checkpoint**: `update_pet` works end-to-end alongside US1's lookup tools.

---

## Phase 4: User Story 3 - Remove a pet record through an agent (Priority: P3)

**Goal**: An agent can delete a pet by id so it no longer appears in lookups, with a repeated delete reported as "not found" rather than a false success.

**Independent Test**: With the tool server connected to an agent, ask it to delete a pet by identifier, then confirm (via a lookup) that it is no longer found (`quickstart.md` step 4).

### Implementation for User Story 3

- [X] T017 [P] [US3] Create the `DeletePetInput` DTO (`petId`, required number) in `packages/mcp/mcp/pet/dto/delete-pet.input.ts`, per `data-model.md`'s `DeletePetInput` and `contracts/pet-tools.md`'s `delete_pet` input schema
- [X] T018 [US3] Implement `delete_pet` as a new `@Tool` method on `PetService` in `packages/mcp/mcp/pet/index.ts`: validate `petId` is present before calling the API, call `DELETE /pet/{petId}` via `apiClient`, return a `{ petId, deleted: true }` confirmation on success, and let `error-mapper.ts` surface a 404 (including on a repeated delete) as `not_found` (depends on T002, T017)
- [X] T019 [US3] Unit tests for `delete_pet` (success, `not_found` for a non-existent/already-deleted id, client-side validation for a missing/invalid `petId`) in `packages/mcp/test/pet.service.spec.ts` (depends on T018)
- [X] T020 [US3] Manually verify the delete flow, including deleting twice in a row and confirming the second attempt reports `not_found`, using MCP Inspector, following `quickstart.md` step 4 (depends on T018)

**Checkpoint**: All five new Pet tools (plus the existing `create_pet`) are independently functional.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Final checks spanning all three stories, and closing out the board item that tracked this feature.

- [X] T021 [P] Run `npm run lint` and `npm run format` at the repo root and fix any findings in `packages/mcp`, confirming the new files conform to the shared root ESLint/Prettier config without a forked configuration
- [X] T022 Run the full `quickstart.md` validation end-to-end against the Docker Compose stack (steps 1–5, including the step-5 Pet-Store-unreachable check against all five new tools), confirming every Success Criteria mapping in `spec.md` holds (depends on T001–T020)
- [X] T023 Update `board.md`: move the five `Tools — Pet` checklist items out of "In Progress" into "Done" (checked off, each still tagged `spec 006-mcp-pet-tools`), once T001–T022 are complete

---

## Dependencies & Execution Order

### Phase Dependencies

- **Foundational (Phase 1)**: No dependencies — can start immediately. BLOCKS all user stories, since US1's `get_pet_by_id`, US2's `update_pet`, and US3's `delete_pet` all need the `not_found` category from T001/T002.
- **User Stories (Phase 2–4)**: All depend on Foundational phase completion. Each is independently testable per its own Independent Test above; `find_pets_by_status`/`find_pets_by_tags` in US1 don't need T001/T002 at all (they have no `not_found` case) but are grouped with US1 per the spec's story boundaries.
- **Polish (Phase 5)**: Depends on all three user stories being complete.

### Within Each User Story

- DTOs before the `@Tool` method that consumes them.
- `@Tool` method implementation before its unit tests and before manual Inspector verification.
- Unit tests may be written alongside (not strictly before) implementation, since no TDD approach was requested.

### Parallel Opportunities

- Foundational: T001 can run alone; T002 depends on it (sequential, same two-file change).
- US1: T003, T004, T005 (different DTO files) can run in parallel once Phase 1 completes. T006, T007, T008 all edit `packages/mcp/mcp/pet/index.ts` and so are not safely parallel with each other, even though each depends on a different DTO. T009, T010, T011 all edit `packages/mcp/test/pet.service.spec.ts` and are likewise sequential with each other.
- US2 and US3 can proceed in parallel with each other (different DTO files, and both only need Phase 1), though each one's own tasks against `mcp/pet/index.ts` and `test/pet.service.spec.ts` are sequential internally for the same file-conflict reason as US1.
- T021 (lint/format) has no code dependency and can run anytime after any implementation task lands.

---

## Parallel Example: User Story 1

```bash
# Launch independent DTO tasks for User Story 1 together:
Task: "Create GetPetByIdInput DTO in packages/mcp/mcp/pet/dto/get-pet-by-id.input.ts"
Task: "Create FindPetsByStatusInput DTO in packages/mcp/mcp/pet/dto/find-pets-by-status.input.ts"
Task: "Create FindPetsByTagsInput DTO in packages/mcp/mcp/pet/dto/find-pets-by-tags.input.ts"
```

## Parallel Example: User Story 2 + User Story 3 (cross-story)

```bash
# Once Phase 1 is complete, these two stories' DTO tasks can run in parallel with each other:
Task: "Create UpdatePetInput DTO in packages/mcp/mcp/pet/dto/update-pet.input.ts"
Task: "Create DeletePetInput DTO in packages/mcp/mcp/pet/dto/delete-pet.input.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Foundational (CRITICAL — blocks all stories).
2. Complete Phase 2: User Story 1.
3. **STOP and VALIDATE**: confirm `get_pet_by_id`, `find_pets_by_status`, and `find_pets_by_tags` are discoverable and callable via MCP Inspector (`quickstart.md` step 2).
4. Deploy/demo if ready — read access to the Pet Store is already a complete, usable increment on top of `create_pet`.

### Incremental Delivery

1. Foundational → shared `not_found` category exists.
2. Add User Story 1 → agents can look up pets by id/status/tag (MVP for this feature).
3. Add User Story 2 → agents can update an existing pet's record.
4. Add User Story 3 → agents can delete a pet record.
5. Polish → lint/format clean, full quickstart validated, board.md updated to Done.

---

## Notes

- `[P]` tasks touch different files with no completed-task dependency between them; tasks against the shared `mcp/pet/index.ts` or `test/pet.service.spec.ts` files are intentionally left unmarked even within the same story, since those files are shared across this feature's tools.
- Commit after each task or logical group.
- Stop at any checkpoint to validate a story independently before moving to the next.
- T023 (closing out `board.md`) is deliberately last — per the original board-driven request for this feature, the board item should only move to "Done" once implementation is actually complete.
