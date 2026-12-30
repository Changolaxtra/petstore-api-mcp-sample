# Implementation Plan: Prompts & Resources — Inventory

**Branch**: `main` (no feature branch created for this planning run — no `before_specify`/`before_plan` branch hook is enabled; the spec/plan live directly under `specs/008-mcp-prompts-resources/`) | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/008-mcp-prompts-resources/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Add one `@Prompt` (`inventory_health_check`) and two `@Resource`s (`inventory-snapshot`, `pet-status-values`) to `packages/mcp` — the first use of these two LeanMCP primitives in this package, which until now only exposed `@Tool`s. `inventory_health_check` and `inventory-snapshot` are added to the existing `StoreService` (`mcp/store/index.ts`) and reuse `get_inventory`'s underlying live fetch of `GET /store/inventory`; `pet-status-values` is added to the existing `PetService` (`mcp/pet/index.ts`) and returns the status enum it already validates against, with no API call. The prompt pre-computes its stock-health answer (counts + low-stock call-outs at a threshold of 5 + an overall verdict) rather than returning a bare instruction template, so that a failed Pet Store lookup surfaces as a failed prompt invocation, matching `spec.md`'s failure-path requirements (research.md §1). Because LeanMCP's resource/prompt request handlers don't preserve the JSON-structured-error convention the existing `@Tool`s use (`throwApiCallError`), `mcp/http/error-mapper.ts` is generalized with a new `throwPlainApiError` built on the same categorization logic, used only by these new primitives (research.md §2, data-model.md). The `customer_account_summary` prompt remains out of scope (deferred per spec.md's Assumptions) and nothing related to it is touched here.

## Technical Context

**Language/Version**: TypeScript 5.7 (`strict: true`), Node.js 22 (matches root `engines`/`.nvmrc`) — unchanged from the existing `packages/mcp` scaffold

**Primary Dependencies**: `@leanmcp/core` (already a dependency; this feature is the first to use its `@Prompt`/`@Resource` decorators, confirmed present and working the same way as `@Tool` in the installed `0.4.7`), `axios`/`axios-retry` (via the existing shared `apiClient`, reused as-is) — no new dependencies, no version bump

**Storage**: N/A — no persistent storage; `inventory_health_check`/`inventory-snapshot` read live from the Pet Store API on every call, nothing is cached

**Testing**: Jest (unit), `axios-mock-adapter` to stub `apiClient`, following the existing pattern in `test/store.service.spec.ts`/`test/pet.service.spec.ts`; manual/exploratory verification via MCP Inspector per `quickstart.md` (the inspector supports listing/invoking prompts and reading resources, not only tools)

**Target Platform**: Linux container (Docker Compose), Node 22 runtime — unchanged, no new services or compose changes needed

**Project Type**: Single backend service (MCP tool server) — extends the existing `packages/mcp` package's already-registered `StoreService`/`PetService`, no new package, no new service file

**Constraints**: Must never access PostgreSQL directly or import `packages/api` internals (Principle III); `inventory_health_check`/`inventory-snapshot` must reflect live data on every call, never a cached value; `pet-status-values` must not depend on the Pet Store system being reachable; failures from the two API-backed primitives must be clear, human-readable errors, never a raw Axios exception/stack trace, and never the JSON-structured `@Tool` error envelope (research.md §2); the `error-mapper.ts` refactor must not change any existing `@Tool`'s error output (`errorCategory`, message wording, or shape)

**Scale/Scope**: Three new primitives in this feature (`inventory_health_check` prompt, `inventory-snapshot` resource, `pet-status-values` resource); no new tools, no new DTOs/input classes (all three take no input); `customer_account_summary` explicitly out of scope; single-instance local/dev deployment, no concurrency or multi-tenancy requirements beyond what Express/LeanMCP already provide

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Contract-First Development | PASS | `inventory-snapshot` and the prompt's underlying fetch reuse the same live `GET /store/inventory` call `get_inventory` already makes against the generated types in `mcp/http/types.generated.ts`; `pet-status-values` reuses the existing `KNOWN_PET_STATUSES` constant rather than hand-deriving a second copy of the enum. No new endpoint, no new hand-written duplicate type. |
| II. Liquibase Owns the Schema | N/A | `packages/mcp` has no database and makes no schema changes. |
| III. Package Boundaries Are HTTP, Not Imports | PASS | The two API-backed primitives call the existing Pet Store API only through the shared Axios client (`apiClient`); `pet-status-values` makes no network call at all. No DB credentials, no imports of `packages/api` source. |
| IV. Typed, Explicit Data Access | PASS (by scope) | `packages/mcp`'s `tsconfig.json` already runs `strict: true`; no data-access layer applies here since there is no database. |
| V. Spec-Driven Delivery | PASS | This feature is going through specify → plan → tasks → implement; this Constitution Check gate is being evaluated before Phase 0 and will be re-checked after Phase 1. |

No violations identified. **Complexity Tracking is not needed for this plan.**

**Post-Phase 1 re-check**: Design artifacts (`research.md`, `data-model.md`, `contracts/`, `quickstart.md`) introduce one shared-module change (`mcp/http/error-mapper.ts` gains an internal `buildApiErrorDetails` helper and an exported `throwPlainApiError`, with `throwApiCallError`'s existing behavior and signature unchanged) and no new dependencies, no database access, no cross-package imports, and no hand-maintained duplicate types. Gate outcomes above are unchanged after design.

## Project Structure

### Documentation (this feature)

```text
specs/008-mcp-prompts-resources/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
│   └── prompts-resources.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

**Structure Decision**: Extends the existing `packages/mcp` package (no new package, no new service file). Adds the two new `StoreService` primitives in place in `mcp/store/index.ts`, and the new `PetService` resource in place in `mcp/pet/index.ts`, following the same one-service-per-OpenAPI-tag boundary already documented in `packages/mcp/CLAUDE.md` (research.md §3). The shared error mapper (`mcp/http/error-mapper.ts`) is generalized in place rather than duplicated. No frontend/mobile structure applies; this remains a backend-only tool server.

```text
packages/mcp/
├── mcp/
│   ├── pet/
│   │   └── index.ts                            # updated — adds pet_status_values (@Resource)
│   ├── store/
│   │   └── index.ts                            # updated — adds inventory_health_check (@Prompt), inventory_snapshot (@Resource)
│   │                                            # (no new dto/ files — all three new primitives take no input)
│   └── http/
│       ├── api-client.ts                       # existing, unchanged
│       ├── auth.ts                              # existing, unchanged
│       ├── error-mapper.ts                     # updated — adds buildApiErrorDetails + throwPlainApiError (data-model.md)
│       ├── tool-error.ts                       # existing, unchanged
│       └── types.generated.ts                  # existing, unchanged (Inventory shape already present)
├── test/
│   ├── pet.service.spec.ts                     # updated — adds pet_status_values cases
│   └── store.service.spec.ts                   # updated — adds inventory_health_check/inventory_snapshot cases
└── (package.json, tsconfig.json, Dockerfile, .env.example — unchanged)
```

## Complexity Tracking

> No entries — Constitution Check reported no violations.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| _none_ | — | — |
