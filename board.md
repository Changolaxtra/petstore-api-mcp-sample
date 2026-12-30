# MCP Server — Build Board

Tracks the MCP primitives (`packages/mcp`) proposed on top of the Petstore API's OpenAPI contract. Each item should become its own Spec Kit feature (`/speckit.specify` → `/speckit.plan` → `/speckit.tasks` → `/speckit.implement`) under `specs/<feature>/`. Move items between columns as they progress; link the `specs/<feature>` slug once one exists for that item.

## Done

- [x] **Tool: `create_pet`** — Pet — `POST /pet` — spec `005-mcp-create-pet-tool`
- [x] **Tool: `update_pet`** — Pet — `PUT /pet` — full update of an existing pet by id — spec `006-mcp-pet-tools`
- [x] **Tool: `get_pet_by_id`** — Pet — `GET /pet/{petId}` — fetch a single pet by id — spec `006-mcp-pet-tools`
- [x] **Tool: `find_pets_by_status`** — Pet — `GET /pet/findByStatus` — list pets filtered by `available`/`pending`/`sold` — spec `006-mcp-pet-tools`
- [x] **Tool: `find_pets_by_tags`** — Pet — `GET /pet/findByTags` — list pets filtered by tag(s) — spec `006-mcp-pet-tools`
- [x] **Tool: `delete_pet`** — Pet — `DELETE /pet/{petId}` — remove a pet by id — spec `006-mcp-pet-tools`
- [x] **Tool: `get_inventory`** — Store — `GET /store/inventory` — pet counts grouped by status — spec `007-mcp-store-tools`
- [x] **Tool: `place_order`** — Store — `POST /store/order` — place an order for a pet — spec `007-mcp-store-tools`
- [x] **Tool: `get_order_by_id`** — Store — `GET /store/order/{orderId}` — fetch a single order by id — spec `007-mcp-store-tools`
- [x] **Tool: `delete_order`** — Store — `DELETE /store/order/{orderId}` — cancel/delete an order by id — spec `007-mcp-store-tools`

## Backlog

### Prompts

- [ ] **Prompt: `inventory_health_check`** — drives `get_inventory` and guides the agent to flag low-stock statuses and summarize stock health
- [ ] **Prompt: `customer_account_summary`** — drives `get_user_by_name` combined with known order lookups to produce a support-style account summary

### Resources

- [ ] **Resource: `inventory-snapshot`** — read-only `application/json` view of `GET /store/inventory`, attachable as context without an explicit tool call
- [ ] **Resource: `pet-status-values`** — static enum reference (`available`, `pending`, `sold`) for grounding validation/UI without guessing

## In Progress

_(none yet)_
