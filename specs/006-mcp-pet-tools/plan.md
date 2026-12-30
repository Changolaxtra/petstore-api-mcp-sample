# Implementation Plan: Complete the Pet Tool Set (`mcp/pet` — `PetService`)

**Branch**: `main` (no feature branch created for this planning run — no `before_specify`/`before_plan` branch hook is enabled; the spec/plan live directly under `specs/006-mcp-pet-tools/`) | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/006-mcp-pet-tools/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Add the five remaining `PetService` tools — `update_pet`, `get_pet_by_id`, `find_pets_by_status`, `find_pets_by_tags`, `delete_pet` — to the existing `packages/mcp` LeanMCP server, alongside the already-shipped `create_pet`. Each tool gets its own `@SchemaConstraint`-annotated input class under `mcp/pet/dto/`, is added as a method on the existing `PetService` in `mcp/pet/index.ts`, and calls the existing Pet Store API over the shared Axios client (`mcp/http/api-client.ts`) — never a database. Client-side validation (missing/invalid id, unrecognized status, empty tags list) rejects bad requests before any HTTP call, mirroring `create_pet`'s existing defensive-validation pattern. The shared error mapper (`mcp/http/error-mapper.ts`) gains a distinct `not_found` error category so `get_pet_by_id`, `update_pet`, and `delete_pet` can report "no such pet" as a clear, non-retryable outcome instead of a generic validation error, while 4xx/5xx/network failures keep flowing through the same `validation`/`transient`/`permanent` categories `create_pet` already uses.

## Technical Context

**Language/Version**: TypeScript 5.7 (`strict: true`), Node.js 22 (matches root `engines`/`.nvmrc`) — unchanged from the existing `packages/mcp` scaffold

**Primary Dependencies**: `@leanmcp/core` (MCP tool framework), `axios` (HTTP client to the API, via the existing shared `apiClient`), `axios-retry` (idempotent-GET retry, already configured) — no new dependencies; this feature only adds tools/DTOs/tests to the package scaffolded in `005-mcp-create-pet-tool`

**Storage**: N/A — no persistent storage; the only in-memory state remains the cached API key already managed by `mcp/http/auth.ts`

**Testing**: Jest (unit), `axios-mock-adapter` to stub `apiClient` per tool, following the existing pattern in `test/pet.service.spec.ts`; manual/exploratory verification via MCP Inspector per `quickstart.md`

**Target Platform**: Linux container (Docker Compose), Node 22 runtime — unchanged, no new services or compose changes needed

**Project Type**: Single backend service (MCP tool server) — extends the existing `packages/mcp` package, no new package

**Performance Goals**: Not a scale-sensitive feature; each capability adds negligible overhead (sub-second, excluding the API's own latency) on top of a single downstream HTTP call

**Constraints**: Must never access PostgreSQL directly or import `packages/api` internals (Principle III); `update_pet` is a full-record replace, not a patch, and must say so in its description; list/delete/lookup tools must reuse the existing authenticated `apiClient` rather than a new client; must not expose the API credential to the calling agent/end user

**Scale/Scope**: Five tools in this feature (`update_pet`, `get_pet_by_id`, `find_pets_by_status`, `find_pets_by_tags`, `delete_pet`); no store/user capabilities; single-instance local/dev deployment, no concurrency or multi-tenancy requirements beyond what Express/LeanMCP already provide

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Contract-First Development | PASS | All five tools' request/response shapes come from the already-generated `components['schemas']['Pet']` and `operations[...]` types in `mcp/http/types.generated.ts` (generated from `packages/api/swagger/openapi_pet_store.json`). No hand-written duplicate types; no regeneration needed since the operations (`updatePet`, `getPetById`, `findPetsByStatus`, `findPetsByTags`, `deletePet`) are already present in that generated file. |
| II. Liquibase Owns the Schema | N/A | `packages/mcp` has no database and makes no schema changes. |
| III. Package Boundaries Are HTTP, Not Imports | PASS | All five tools call the existing Pet Store API only through the shared Axios client (`apiClient`); no DB credentials, no imports of `packages/api` source. |
| IV. Typed, Explicit Data Access | PASS (by scope) | `packages/mcp`'s `tsconfig.json` already runs `strict: true`; no data-access layer applies here since there is no database. |
| V. Spec-Driven Delivery | PASS | This feature is going through specify → plan → tasks → implement; this Constitution Check gate is being evaluated before Phase 0 and will be re-checked after Phase 1. |

No violations identified. **Complexity Tracking is not needed for this plan.**

**Post-Phase 1 re-check**: Design artifacts (`research.md`, `data-model.md`, `contracts/`, `quickstart.md`) introduce one shared-module change (a new `not_found` `ErrorCategory` value in `mcp/http/tool-error.ts` / `error-mapper.ts`) and no new dependencies, no database access, no cross-package imports, and no hand-maintained duplicate types. Gate outcomes above are unchanged after design.

## Project Structure

### Documentation (this feature)

```text
specs/006-mcp-pet-tools/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
│   └── pet-tools.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

**Structure Decision**: Extends the existing `packages/mcp` package (no new package, no new service). All changes land inside `packages/mcp/mcp/pet/` (new input DTOs + new `@Tool` methods on the existing `PetService`) and `packages/mcp/mcp/http/` (the shared error mapper gains a `not_found` category). No frontend/mobile structure applies; this remains a backend-only tool server.

```text
packages/mcp/
├── mcp/
│   ├── pet/
│   │   ├── index.ts                        # PetService — adds 5 new @Tool methods alongside existing create_pet
│   │   └── dto/
│   │       ├── create-pet.input.ts         # existing, unchanged
│   │       ├── update-pet.input.ts         # new — UpdatePetInput (full-record replace)
│   │       ├── get-pet-by-id.input.ts      # new — GetPetByIdInput
│   │       ├── find-pets-by-status.input.ts # new — FindPetsByStatusInput
│   │       ├── find-pets-by-tags.input.ts  # new — FindPetsByTagsInput
│   │       └── delete-pet.input.ts         # new — DeletePetInput
│   └── http/
│       ├── api-client.ts                   # existing, unchanged
│       ├── auth.ts                         # existing, unchanged
│       ├── error-mapper.ts                 # updated — distinguishes 404 as `not_found`
│       ├── tool-error.ts                   # updated — ErrorCategory gains `not_found`
│       └── types.generated.ts              # existing, unchanged (already has the needed operations)
├── test/
│   └── pet.service.spec.ts                 # extended with cases for all 5 new tools
└── (package.json, tsconfig.json, Dockerfile, .env.example — unchanged)
```

## Complexity Tracking

> No entries — Constitution Check reported no violations.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| _none_ | — | — |
