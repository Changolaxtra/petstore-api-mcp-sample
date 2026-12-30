# Quickstart: Validate the Completed Pet Tool Set

Prerequisites: the full stack running via `docker compose up` (Postgres + Liquibase + `api` + `mcp`), or `packages/api` and `packages/mcp` each running locally per their own `CLAUDE.md`/`.env.example`. The MCP server is reachable at `http://localhost:<MCP_PORT>/mcp` (see `packages/mcp/.env.example` for the port).

## 1. Confirm all five tools are discoverable

1. Open MCP Inspector and connect to `http://localhost:<MCP_PORT>/mcp`.
2. Confirm the capability list now includes, alongside the existing `create_pet`: `update_pet`, `get_pet_by_id`, `find_pets_by_status`, `find_pets_by_tags`, `delete_pet`.
3. For each, confirm its description and input schema are readable without consulting source code (see `contracts/pet-tools.md` for the expected wording).

**Expected outcome**: 6 total pet capabilities listed, each with a human-readable description and input shape.

## 2. Lookup flow (`get_pet_by_id`, `find_pets_by_status`, `find_pets_by_tags`)

1. Use `create_pet` (already shipped) to create a pet, e.g. `{ name: "Rex", photoUrls: ["https://example.com/rex.jpg"], status: "available", tags: [{ name: "friendly" }] }`. Note the returned `id`.
2. Call `get_pet_by_id` with that `id` — expect the pet's details back.
3. Call `get_pet_by_id` with an id that does not exist (e.g. `999999`) — expect a `not_found` structured error, not a crash.
4. Call `find_pets_by_status` with `["available"]` — expect the created pet in the results.
5. Call `find_pets_by_status` with an invalid value (e.g. `["lost"]`) — expect a `validation` structured error naming the valid statuses, with no call reaching the API (verify in `api` logs: no incoming request for this call).
6. Call `find_pets_by_tags` with `["friendly"]` — expect the created pet in the results.
7. Call `find_pets_by_tags` with `[]` — expect a `validation` structured error, with no call reaching the API.

**Expected outcome**: All lookups return correct, current data; invalid inputs are rejected clearly before any API call; a non-existent id reports `not_found`.

## 3. Update flow (`update_pet`)

1. Call `update_pet` with the same `id` from step 2, a new `status: "sold"`, and the same `name`/`photoUrls`.
2. Call `get_pet_by_id` again with that `id` — expect `status` to now read `"sold"`.
3. Call `update_pet` with a non-existent `id` — expect a `not_found` structured error, no record altered.
4. Call `update_pet` omitting `name` or `photoUrls` — expect a `validation` structured error, with no call reaching the API.

**Expected outcome**: A real update is reflected on the next lookup; missing/non-existent inputs are rejected clearly, never silently ignored or partially applied.

## 4. Delete flow (`delete_pet`)

1. Call `delete_pet` with the `id` from step 2 — expect a deletion confirmation.
2. Call `get_pet_by_id` with that same `id` — expect `not_found`.
3. Call `delete_pet` again with that same `id` — expect `not_found`, not a false success.

**Expected outcome**: The pet is gone from subsequent lookups; repeated deletes are reported as "not found," never as a repeated success.

## 5. Failure-mode check (Pet Store system unreachable)

1. Stop the `api` service (`docker compose stop api`, or kill the local process).
2. Call any of the five tools.
3. Expect a `transient` structured error reporting the Pet Store system is unreachable — not a crash, hang, or raw stack trace.
4. Restart `api` and confirm the tools work again without restarting `mcp`.

**Expected outcome**: Every tool fails clearly and recovers once the dependency is back, matching `create_pet`'s existing behavior (SC-004, SC-005 in `spec.md`).

## Automated coverage

Run `npm test --workspace packages/mcp` (Jest + `axios-mock-adapter`) to exercise the same scenarios above without a running API — see `test/pet.service.spec.ts` for the per-tool success/validation/not-found/transient cases this feature adds.
