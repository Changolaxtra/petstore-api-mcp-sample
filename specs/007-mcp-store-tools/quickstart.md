# Quickstart: Validate the New Store Tool Set

Prerequisites: the full stack running via `docker compose up` (Postgres + Liquibase + `api` + `mcp`), or `packages/api` and `packages/mcp` each running locally per their own `CLAUDE.md`/`.env.example`. The MCP server is reachable at `http://localhost:<MCP_PORT>/mcp` (see `packages/mcp/.env.example` for the port).

## 1. Confirm all four tools are discoverable

1. Open MCP Inspector and connect to `http://localhost:<MCP_PORT>/mcp`.
2. Confirm the capability list now includes, alongside the existing pet tools: `get_inventory`, `place_order`, `get_order_by_id`, `delete_order`.
3. For each, confirm its description and input schema are readable without consulting source code (see `contracts/store-tools.md` for the expected wording).

**Expected outcome**: 4 new store capabilities listed, each with a human-readable description and input shape (`get_inventory` with no required input).

## 2. Inventory flow (`get_inventory`)

1. Call `get_inventory` with no arguments.
2. Confirm the result is a map of status to count (e.g. `{ "available": 3, "pending": 1, "sold": 7 }`), matching the real state of the Pet Store system (cross-check against `find_pets_by_status` results from `006-mcp-pet-tools`, if available).

**Expected outcome**: Counts reflect current data; a status with zero pets still appears with a count of `0`, not omitted.

## 3. Order placement and lookup flow (`place_order`, `get_order_by_id`)

1. Use `create_pet` (already shipped) to create a pet if one is not already available. Note the returned pet `id`.
2. Call `place_order` with that pet's `id` and a `quantity` of `2` — expect the resulting `Order` back, including a server-assigned `id`.
3. Call `get_order_by_id` with that order's `id` — expect the same order's details back.
4. Call `get_order_by_id` with an id that does not exist (e.g. `999999`) — expect a `not_found` structured error, not a crash.
5. Call `place_order` with `quantity: 0` — expect a `validation` structured error, with no call reaching the API.
6. Call `place_order` with a `petId` that does not exist (e.g. `999999`) — expect a `not_found` structured error, no order created.
7. Call `place_order` with `status: "shipped"` (not a known status) — expect a `validation` structured error naming the valid statuses, with no call reaching the API.

**Expected outcome**: A real order is placed and immediately visible via lookup; invalid inputs and a non-existent referenced pet are rejected clearly, never as a false success.

## 4. Cancellation flow (`delete_order`)

1. Call `delete_order` with the order `id` from step 3.2 above — expect a cancellation confirmation.
2. Call `get_order_by_id` with that same `id` — expect `not_found`.
3. Call `delete_order` again with that same `id` — expect `not_found`, not a false success.

**Expected outcome**: The order is gone from subsequent lookups; repeated cancellations are reported as "not found," never as a repeated success.

## 5. Failure-mode check (Pet Store system unreachable)

1. Stop the `api` service (`docker compose stop api`, or kill the local process).
2. Call any of the four tools.
3. Expect a `transient` structured error reporting the Pet Store system is unreachable — not a crash, hang, or raw stack trace.
4. Restart `api` and confirm the tools work again without restarting `mcp`.

**Expected outcome**: Every tool fails clearly and recovers once the dependency is back, matching the existing pet tools' behavior (SC-004, SC-005 in `spec.md`).

## Automated coverage

Run `npm test --workspace packages/mcp` (Jest + `axios-mock-adapter`) to exercise the same scenarios above without a running API — see `test/store.service.spec.ts` for the per-tool success/validation/not-found/transient cases this feature adds, and confirm `test/pet.service.spec.ts` still passes unchanged after the shared error-mapper generalization (research.md §4).
