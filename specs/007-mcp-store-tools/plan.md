# Implementation Plan: Tools — Store (`mcp/store` — `StoreService`)

**Branch**: `main` (no feature branch created for this planning run — no `before_specify`/`before_plan` branch hook is enabled; the spec/plan live directly under `specs/007-mcp-store-tools/`) | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-mcp-store-tools/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Add a new `StoreService` to `packages/mcp` exposing the four Store board items — `get_inventory`, `place_order`, `get_order_by_id`, `delete_order` — as `@Tool`-decorated methods, mirroring the shape and conventions `PetService` already established in `005-mcp-create-pet-tool`/`006-mcp-pet-tools`. Each tool gets its own `@SchemaConstraint`-annotated input class under `mcp/store/dto/` (except `get_inventory`, which takes no input), and calls the existing Pet Store API over the shared Axios client (`mcp/http/api-client.ts`) — never a database. Client-side validation (invalid `petId`, non-positive `quantity`, unrecognized `status`, invalid `orderId`) rejects bad requests before any HTTP call, mirroring the pet tools' existing defensive-validation pattern. The shared error mapper (`mcp/http/error-mapper.ts`) is generalized to take a resource label parameter so its `not_found`/`permanent` messages read correctly for orders ("order") as well as pets ("pet"), instead of a hardcoded "pet" string; `place_order`'s 404 case (which the real API raises when the referenced `petId` doesn't exist, not when the order doesn't) uses a generic "resource" label since the API's own error detail already names what was missing.

## Technical Context

**Language/Version**: TypeScript 5.7 (`strict: true`), Node.js 22 (matches root `engines`/`.nvmrc`) — unchanged from the existing `packages/mcp` scaffold

**Primary Dependencies**: `@leanmcp/core` (MCP tool framework), `axios` (HTTP client to the API, via the existing shared `apiClient`), `axios-retry` (idempotent-GET retry, already configured) — no new dependencies; this feature only adds a new service/tools/DTOs/tests to the package scaffolded in `005-mcp-create-pet-tool`

**Storage**: N/A — no persistent storage; the only in-memory state remains the cached API key already managed by `mcp/http/auth.ts`

**Testing**: Jest (unit), `axios-mock-adapter` to stub `apiClient` per tool, following the existing pattern in `test/pet.service.spec.ts`; manual/exploratory verification via MCP Inspector per `quickstart.md`

**Target Platform**: Linux container (Docker Compose), Node 22 runtime — unchanged, no new services or compose changes needed

**Project Type**: Single backend service (MCP tool server) — extends the existing `packages/mcp` package with a new `StoreService`, no new package

**Constraints**: Must never access PostgreSQL directly or import `packages/api` internals (Principle III); `place_order` must reject a non-positive `quantity` and an unrecognized `status` client-side before calling the API; `get_order_by_id`/`delete_order` must reuse the existing authenticated `apiClient` rather than a new client; must not expose the API credential to the calling agent/end user; the shared error mapper's wording generalization must not change any existing `PetService` test's asserted `errorCategory` values

**Scale/Scope**: Four tools in this feature (`get_inventory`, `place_order`, `get_order_by_id`, `delete_order`); no pet/user capabilities; single-instance local/dev deployment, no concurrency or multi-tenancy requirements beyond what Express/LeanMCP already provide

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Contract-First Development | PASS | All four tools' request/response shapes come from the already-generated `components['schemas']['Order']` and `operations[...]` types in `mcp/http/types.generated.ts` (generated from `packages/api/swagger/openapi_pet_store.json`). No hand-written duplicate types; no regeneration needed since the operations (`getInventory`, `placeOrder`, `getOrderById`, `deleteOrder`) are already present in that generated file. |
| II. Liquibase Owns the Schema | N/A | `packages/mcp` has no database and makes no schema changes. |
| III. Package Boundaries Are HTTP, Not Imports | PASS | All four tools call the existing Pet Store API only through the shared Axios client (`apiClient`); no DB credentials, no imports of `packages/api` source. |
| IV. Typed, Explicit Data Access | PASS (by scope) | `packages/mcp`'s `tsconfig.json` already runs `strict: true`; no data-access layer applies here since there is no database. |
| V. Spec-Driven Delivery | PASS | This feature is going through specify → plan → tasks → implement; this Constitution Check gate is being evaluated before Phase 0 and will be re-checked after Phase 1. |

No violations identified. **Complexity Tracking is not needed for this plan.**

**Post-Phase 1 re-check**: Design artifacts (`research.md`, `data-model.md`, `contracts/`, `quickstart.md`) introduce one shared-module change (generalizing `mcp/http/error-mapper.ts#throwApiCallError` to accept a resource-label parameter, with no change to the `ErrorCategory` union itself — `not_found` already exists from `006-mcp-pet-tools`) and no new dependencies, no database access, no cross-package imports, and no hand-maintained duplicate types. Gate outcomes above are unchanged after design.

## Project Structure

### Documentation (this feature)

```text
specs/007-mcp-store-tools/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
│   └── store-tools.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

**Structure Decision**: Extends the existing `packages/mcp` package (no new package). Adds a new `mcp/store/` service directory alongside the existing `mcp/pet/`, following the same one-service-per-OpenAPI-tag boundary already documented in `packages/mcp/CLAUDE.md`. The shared error mapper (`mcp/http/error-mapper.ts`) is generalized in place rather than duplicated. No frontend/mobile structure applies; this remains a backend-only tool server.

```text
packages/mcp/
├── mcp/
│   ├── pet/                                    # existing, unchanged by this feature
│   ├── store/
│   │   ├── index.ts                            # new — StoreService with 4 @Tool methods
│   │   └── dto/
│   │       ├── place-order.input.ts            # new — PlaceOrderInput
│   │       ├── get-order-by-id.input.ts        # new — GetOrderByIdInput
│   │       └── delete-order.input.ts           # new — DeleteOrderInput
│   │                                            # (get_inventory takes no input class)
│   └── http/
│       ├── api-client.ts                       # existing, unchanged
│       ├── auth.ts                              # existing, unchanged
│       ├── error-mapper.ts                     # updated — resource-label parameter instead of hardcoded "pet"
│       ├── tool-error.ts                       # existing, unchanged (`not_found` category already added in 006)
│       └── types.generated.ts                  # existing, unchanged (already has the needed operations)
├── test/
│   ├── pet.service.spec.ts                     # unchanged
│   └── store.service.spec.ts                   # new — cases for all 4 new tools
└── (package.json, tsconfig.json, Dockerfile, .env.example — unchanged)
```

## Complexity Tracking

> No entries — Constitution Check reported no violations.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| _none_ | — | — |
