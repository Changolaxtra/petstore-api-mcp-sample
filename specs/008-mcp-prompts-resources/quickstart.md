# Quickstart: Validate the New Prompt and Resources

Prerequisites: the full stack running via `docker compose up` (Postgres + Liquibase + `api` + `mcp`), or `packages/api` and `packages/mcp` each running locally per their own `CLAUDE.md`/`.env.example`. The MCP server is reachable at `http://localhost:<MCP_PORT>/mcp` (see `packages/mcp/.env.example` for the port).

## 1. Confirm the new primitives are discoverable

1. Open MCP Inspector and connect to `http://localhost:<MCP_PORT>/mcp`.
2. Under **Prompts**, confirm `inventory_health_check` is listed with no required arguments.
3. Under **Resources**, confirm both `petstore://inventory-snapshot` and `petstore://pet-status-values` are listed, each with `mimeType: application/json`.
4. For each, confirm its description is readable without consulting source code (see `contracts/prompts-resources.md` for the expected wording).

**Expected outcome**: 1 new prompt and 2 new resources listed, alongside the existing pet/store tools from `005-mcp-create-pet-tool`/`006-mcp-pet-tools`/`007-mcp-store-tools`.

## 2. Stock-health prompt (`inventory_health_check`)

1. Ensure at least one pet status currently has a low count — e.g. use `find_pets_by_status`/`delete_pet` (existing tools) to bring one status to 5 or fewer, and leave at least one other status above 5.
2. Call `prompts/get` for `inventory_health_check` with no arguments.
3. Confirm the returned message states every status's current count, explicitly names the low status(es), and gives an overall verdict.
4. Bring every status above the threshold (e.g. via `create_pet`) and call it again — expect the message to state stock levels are healthy, with no status flagged.

**Expected outcome**: The prompt's response always matches the real, current inventory — never a stale or guessed read.

## 3. Inventory snapshot resource (`petstore://inventory-snapshot`)

1. Call `resources/read` for `petstore://inventory-snapshot`.
2. Confirm the JSON content matches what `get_inventory` (existing tool) currently reports.
3. Change the underlying inventory (e.g. `create_pet` or `delete_pet`), then read the resource again.
4. Confirm the second read reflects the change — no caching lag.

**Expected outcome**: The resource always mirrors `get_inventory`'s current output exactly.

## 4. Pet status reference resource (`petstore://pet-status-values`)

1. Call `resources/read` for `petstore://pet-status-values`.
2. Confirm the result is exactly `{ "values": ["available", "pending", "sold"] }`.
3. Read it again — confirm an identical result, with no dependency on any other capability having been called first.

**Expected outcome**: A static, identical result on every read.

## 5. Failure-mode check (Pet Store system unreachable)

1. Stop the `api` service (`docker compose stop api`, or kill the local process).
2. Call `inventory_health_check` and read `petstore://inventory-snapshot`.
3. Expect each to fail with a clear, human-readable error (see `contracts/prompts-resources.md`'s shared error shape) — not a crash, hang, or raw stack trace.
4. Read `petstore://pet-status-values` — expect it to still succeed, since it never calls the Pet Store API.
5. Restart `api` and confirm the prompt and `inventory-snapshot` resource work again without restarting `mcp`.

**Expected outcome**: The two API-backed primitives fail clearly and recover once the dependency is back (SC-005); the static resource is unaffected throughout (SC-004).

## Automated coverage

Run `npm test --workspace packages/mcp` (Jest + `axios-mock-adapter`) to exercise the same scenarios above without a running API — see `test/store.service.spec.ts` for the new `inventory_health_check`/`inventory_snapshot` cases (success, low-stock flagging, all-healthy, transient failure) and `test/pet.service.spec.ts` for the new `pet_status_values` case, and confirm all pre-existing cases in both files still pass unchanged after the shared error-mapper refactor (research.md §2).
