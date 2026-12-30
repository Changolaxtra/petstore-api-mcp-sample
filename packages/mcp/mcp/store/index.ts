import { Prompt, Resource, Tool } from '@leanmcp/core';
import { apiClient } from '../http/api-client';
import { throwApiCallError, throwPlainApiError } from '../http/error-mapper';
import { throwStructuredError } from '../http/tool-error';
import { DeleteOrderInput } from './dto/delete-order.input';
import { GetOrderByIdInput } from './dto/get-order-by-id.input';
import { PlaceOrderInput } from './dto/place-order.input';
import type { components } from '../http/types.generated';

type Order = components['schemas']['Order'];
type Inventory = Record<string, number>;

const KNOWN_ORDER_STATUSES = ['placed', 'approved', 'delivered'] as const;

// A status at or below this count is flagged "low" by inventory_health_check
// (spec.md Assumptions: a default, non-configurable threshold for this demo-
// scale catalog).
const LOW_STOCK_THRESHOLD = 5;

interface DeleteOrderResult {
  orderId: number;
  deleted: true;
}

interface PromptTextResult {
  messages: Array<{
    role: 'user';
    content: { type: 'text'; text: string };
  }>;
}

/**
 * Raw fetch of current inventory, shared by get_inventory,
 * inventory_health_check, and inventory_snapshot so all three read the exact
 * same live data path. Rethrows the raw Axios error — each caller maps it
 * through its own error-reporting convention (data-model.md of
 * 008-mcp-prompts-resources).
 */
async function fetchInventory(): Promise<Inventory> {
  const response = await apiClient.get<Inventory>('/store/inventory');
  return response.data;
}

function buildStockHealthMessage(inventory: Inventory): string {
  const entries = Object.entries(inventory);
  const lines = entries.map(([status, count]) => `${status}: ${count}`);
  const lowStatuses = entries
    .filter(([, count]) => count <= LOW_STOCK_THRESHOLD)
    .map(([status]) => status);
  const verdict =
    lowStatuses.length === 0
      ? 'Stock levels are healthy across all statuses.'
      : `Low stock warning: ${lowStatuses.join(', ')} ${lowStatuses.length === 1 ? 'is' : 'are'} at or below the low-stock threshold of ${LOW_STOCK_THRESHOLD}.`;
  return `Current Pet Store inventory by status:\n${lines.join('\n')}\n\n${verdict}`;
}

function describePlaceOrderAttempt(input: PlaceOrderInput): string {
  return `place_order(petId=${JSON.stringify(input.petId ?? null)}, quantity=${JSON.stringify(input.quantity ?? null)})`;
}

function validatePlaceOrderInput(input: PlaceOrderInput, attemptedQuery: string): void {
  if (typeof input.petId !== 'number' || !Number.isInteger(input.petId)) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'petId is required and must be an integer.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
  if (
    typeof input.quantity !== 'number' ||
    !Number.isInteger(input.quantity) ||
    input.quantity < 1
  ) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'quantity is required and must be a positive integer.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
  if (
    input.status !== undefined &&
    !(KNOWN_ORDER_STATUSES as readonly string[]).includes(input.status)
  ) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: `status, if given, must be one of ${KNOWN_ORDER_STATUSES.join(', ')}.`,
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
}

function describeGetOrderByIdAttempt(input: GetOrderByIdInput): string {
  return `get_order_by_id(orderId=${JSON.stringify(input.orderId ?? null)})`;
}

function validateGetOrderByIdInput(input: GetOrderByIdInput, attemptedQuery: string): void {
  if (typeof input.orderId !== 'number' || !Number.isInteger(input.orderId)) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'orderId is required and must be an integer.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
}

function describeDeleteOrderAttempt(input: DeleteOrderInput): string {
  return `delete_order(orderId=${JSON.stringify(input.orderId ?? null)})`;
}

function validateDeleteOrderInput(input: DeleteOrderInput, attemptedQuery: string): void {
  if (typeof input.orderId !== 'number' || !Number.isInteger(input.orderId)) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'orderId is required and must be an integer.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
}

export class StoreService {
  @Tool({
    description:
      'Returns the current count of pets in the Pet Store grouped by status (e.g. available, pending, sold).',
  })
  async get_inventory(): Promise<Inventory> {
    const attemptedQuery = 'get_inventory()';

    try {
      return await fetchInventory();
    } catch (error) {
      throwApiCallError(error, attemptedQuery, 'inventory');
    }
  }

  @Prompt({
    description:
      'Reports current Pet Store inventory levels by status and flags any status running low on stock.',
  })
  async inventory_health_check(): Promise<PromptTextResult> {
    let inventory: Inventory;
    try {
      inventory = await fetchInventory();
    } catch (error) {
      throwPlainApiError(error, 'inventory');
    }

    return {
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: buildStockHealthMessage(inventory),
          },
        },
      ],
    };
  }

  @Resource({
    description:
      'Read-only snapshot of current Pet Store inventory counts by status, equivalent to the get_inventory tool output.',
    mimeType: 'application/json',
    uri: 'petstore://inventory-snapshot',
  })
  async inventory_snapshot(): Promise<Inventory> {
    try {
      return await fetchInventory();
    } catch (error) {
      throwPlainApiError(error, 'inventory');
    }
  }

  @Tool({
    description:
      "Places a new order for a pet in the Pet Store. Requires the pet's id and a positive quantity; ship date, status, and completion flag are optional.",
    inputClass: PlaceOrderInput,
  })
  async place_order(input: PlaceOrderInput): Promise<Order> {
    const attemptedQuery = describePlaceOrderAttempt(input);

    // LeanMCP's stateless HTTP mode does not reliably gate calls on the
    // advertised JSON Schema before invoking this method, so input shape is
    // re-validated defensively here rather than assumed (see mcp/pet/index.ts).
    validatePlaceOrderInput(input, attemptedQuery);

    try {
      const response = await apiClient.post<Order>('/store/order', {
        petId: input.petId,
        quantity: input.quantity,
        shipDate: input.shipDate,
        status: input.status,
        complete: input.complete,
      });
      return response.data;
    } catch (error) {
      // A 404 here means the referenced petId doesn't exist, not that the
      // order itself is missing — the API's own error detail (surfaced by
      // throwApiCallError) already names the missing pet (research.md §2, §4).
      throwApiCallError(error, attemptedQuery, 'resource');
    }
  }

  @Tool({
    description: "Fetches a single order's current details by id from the Pet Store.",
    inputClass: GetOrderByIdInput,
  })
  async get_order_by_id(input: GetOrderByIdInput): Promise<Order> {
    const attemptedQuery = describeGetOrderByIdAttempt(input);
    validateGetOrderByIdInput(input, attemptedQuery);

    try {
      const response = await apiClient.get<Order>(`/store/order/${input.orderId}`);
      return response.data;
    } catch (error) {
      throwApiCallError(error, attemptedQuery, 'order');
    }
  }

  @Tool({
    description:
      'Cancels (permanently deletes) an order in the Pet Store by id. This cannot be undone.',
    inputClass: DeleteOrderInput,
  })
  async delete_order(input: DeleteOrderInput): Promise<DeleteOrderResult> {
    const attemptedQuery = describeDeleteOrderAttempt(input);
    validateDeleteOrderInput(input, attemptedQuery);

    try {
      await apiClient.delete(`/store/order/${input.orderId}`);
      return { orderId: input.orderId, deleted: true };
    } catch (error) {
      throwApiCallError(error, attemptedQuery, 'order');
    }
  }
}
