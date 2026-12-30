# Feature Specification: Prompts & Resources — Inventory (`inventory_health_check`, `inventory-snapshot`, `pet-status-values`)

**Feature Branch**: `008-mcp-prompts-resources`

**Created**: 2026-12-30

**Status**: Draft

**Input**: User description: "board.md Prompts and Resources" — covering the Prompts and Resources backlog sections. Scope was narrowed during specification (see Assumptions): this feature covers the `inventory_health_check` prompt and both resources (`inventory-snapshot`, `pet-status-values`). The `customer_account_summary` prompt is explicitly deferred — it depends on a `get_user_by_name` capability that does not exist yet.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Get a guided stock health read instead of raw counts (Priority: P1)

An end user working with an AI agent asks a stock-health style question (e.g. "how's our stock looking?"), and the agent uses a guided prompt to produce an interpreted answer — current counts per status, plus an explicit call-out of any status running low — rather than just dumping raw numbers for the user to interpret themselves.

**Why this priority**: Builds directly on the already-shipped inventory capability with no new tool dependency, so it is the fastest path to value in this feature; it was also the first item listed in the board's Prompts backlog, ahead of the customer-summary prompt which depends on a capability that doesn't exist yet.

**Independent Test**: With the tool server connected to a client that supports prompts, invoke the stock-health prompt. Can be fully tested by confirming the response includes the current per-status counts and an explicit low-stock call-out (or a clear "all healthy" statement), without exercising either resource in the same turn.

**Acceptance Scenarios**:

1. **Given** the Pet Store system holds pets across multiple statuses at varying counts, **When** the user invokes the stock-health prompt, **Then** the response reports the current count per status and explicitly flags any status at or below the defined low-stock threshold.
2. **Given** every status currently has a count above the low-stock threshold, **When** the user invokes the prompt, **Then** the response states that stock levels are healthy across all statuses rather than fabricating a concern.
3. **Given** the underlying inventory data cannot currently be retrieved, **When** the user invokes the prompt, **Then** the response reports that the health check could not be completed, rather than guessing at stock levels.

---

### User Story 2 - Attach a live inventory snapshot as background context (Priority: P2)

A developer or agent wants the current inventory counts available as ambient context for a conversation without issuing an explicit, repeatable request each time data is needed, so they attach the inventory snapshot and have that data available going forward.

**Why this priority**: Delivers value for any workflow referencing current inventory multiple times without repeating an explicit request, and it reuses the same underlying inventory data as Story 1; sequenced after the prompt because the prompt is the more immediately visible, higher-value item from the board.

**Independent Test**: Without invoking any prompt or other capability, retrieve the inventory snapshot directly and confirm the returned content matches the Pet Store system's current per-status counts.

**Acceptance Scenarios**:

1. **Given** the Pet Store system holds pets across multiple statuses, **When** a client retrieves the inventory snapshot, **Then** it receives a structured document with the current count per status, matching what the existing inventory capability would currently report.
2. **Given** the Pet Store system's inventory changes between two retrievals of the snapshot, **When** the snapshot is retrieved again, **Then** the second retrieval reflects the updated counts rather than a stale value from the first retrieval.
3. **Given** the underlying inventory data cannot currently be retrieved, **When** a client requests the snapshot, **Then** the request fails with a clear error rather than returning stale or fabricated data.

---

### User Story 3 - Ground pet status values without guessing (Priority: P3)

A developer or agent needs the exact set of valid pet status values (e.g. to validate a value before calling a tool, or to populate a selection list) and retrieves the pet-status reference instead of hardcoding or guessing the list.

**Why this priority**: Lowest-risk item in this feature — purely static, no live dependency — but still valuable for keeping validation grounded in the same status set already used by the existing pet capabilities; sequenced last since it is not on the critical path of the board's Prompts items.

**Independent Test**: Retrieve the pet-status reference directly and confirm it returns exactly the three known status values, independent of any other capability in this feature.

**Acceptance Scenarios**:

1. **Given** no other action has been taken, **When** a client retrieves the pet-status reference, **Then** it receives the complete, exact list of valid pet status values (`available`, `pending`, `sold`) with no extraneous or missing values.
2. **Given** the reference is retrieved multiple times in a row, **When** each retrieval occurs, **Then** every retrieval returns the identical static list.

---

### Edge Cases

- What happens when a status's count sits exactly at the low-stock threshold? It MUST be treated as low (flagged), not healthy — the threshold is inclusive.
- What happens when the Pet Store system has zero pets in every status? The stock-health prompt MUST flag every status as low rather than reporting a generically healthy summary.
- What happens when a client that does not support prompts or resources connects to the tool server? The server MUST continue operating normally for its other capabilities without error.
- What happens if inventory changes mid-request while the snapshot is being retrieved? The retrieval MUST return a single consistent point-in-time view rather than a partially-mixed result.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: This feature MUST add exactly one guided prompt (stock-health) and two read-only resources (inventory snapshot, pet-status reference). No new MCP tool capabilities are added by this feature.
- **FR-002**: The stock-health prompt MUST require no input, MUST obtain current per-status pet counts from the same underlying data as the existing inventory capability, and MUST produce a response that states each status's count and explicitly calls out any status at or below the low-stock threshold.
- **FR-003**: The system MUST apply a single, consistently-used low-stock threshold when evaluating which statuses to flag (see Assumptions for the default value).
- **FR-004**: The inventory-snapshot resource MUST expose the current per-status pet counts as a structured, read-only document, retrievable directly without an explicit tool invocation, and equivalent in content to what the existing inventory capability currently reports.
- **FR-005**: The inventory-snapshot resource MUST reflect live current data on every retrieval; it MUST NOT return a value cached from an earlier point in time.
- **FR-006**: The pet-status-values resource MUST expose a static, read-only list of the exact known pet status values (`available`, `pending`, `sold`), consistent with the status values already used by the existing pet capabilities.
- **FR-007**: The stock-health prompt and both resources MUST each be discoverable via standard MCP listing operations, with a description clear enough for a developer or agent to understand their purpose without reading source code.
- **FR-008**: The stock-health prompt and the inventory-snapshot resource MUST each report a clear error when the underlying Pet Store system is unreachable or errors, rather than crashing or fabricating data.
- **FR-009**: The pet-status-values resource MUST NOT depend on the Pet Store system being reachable, since its content is static.
- **FR-010**: This feature MUST NOT add the `customer_account_summary` prompt or any user-lookup capability; that prompt remains in the backlog pending a future feature that adds a user-lookup capability.

### Key Entities

- **Stock Health Assessment**: The stock-health prompt's derived output — current per-status counts plus which statuses are flagged low and an overall summary statement; computed fresh on each invocation, not persisted.
- **Inventory Snapshot**: A read-only, point-in-time view of per-status pet counts, sourced from the same underlying data as the existing inventory capability; not a persisted entity of its own.
- **Pet Status Reference**: The static, authoritative list of valid pet status values (`available`, `pending`, `sold`) used for grounding validation or selection elsewhere in the system.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A developer can confirm the stock-health prompt and both resources are listed and correctly described via standard MCP listing operations within 1 minute of the tool server starting, without reading any source code.
- **SC-002**: A user can get an actionable stock-health read — counts plus explicit low/healthy call-outs — from a single prompt invocation, without manually computing it from raw numbers themselves.
- **SC-003**: 100% of inventory-snapshot retrievals reflect the Pet Store system's current state at the time of the retrieval, with no observable caching lag.
- **SC-004**: 100% of pet-status-values retrievals return the identical 3-value set, regardless of the Pet Store system's availability.
- **SC-005**: 100% of stock-health prompt invocations and inventory-snapshot retrievals made while the Pet Store system is unreachable or erroring result in a clear, understandable error rather than a crash, a silent failure, or fabricated data.

## Assumptions

- Scope was narrowed from the full board.md "Prompts" and "Resources" backlog sections: this feature covers only the `inventory_health_check` prompt and both resources. The `customer_account_summary` prompt is deferred — it depends on a `get_user_by_name` capability that does not yet exist in the tool server (confirmed: no user-domain service exists in `packages/mcp` today, though the underlying Pet Store API operation it would call already exists). Adding that capability and prompt is left to a future feature.
- The low-stock threshold defaults to a count of 5 or fewer pets in a given status; this is a reasonable default for a demo-scale catalog and is not meant to be user-configurable in this feature.
- The inventory-snapshot resource always performs a live retrieval against the same underlying data path as the existing inventory capability, rather than maintaining a separately cached store of inventory.
- The pet-status-values resource's three values (`available`, `pending`, `sold`) match the status enum already used by the existing pet capabilities; this feature does not introduce new status values.
- Resources in this feature are read directly by a developer, agent, or client tooling rather than always being explicitly requested by an end user in the moment; the "user" framing in the scenarios above reflects who ultimately benefits, consistent with resources being attachable context rather than an on-demand action like a tool or prompt.
