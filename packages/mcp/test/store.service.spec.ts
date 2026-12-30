import MockAdapter from 'axios-mock-adapter';

jest.mock('../mcp/http/auth', () => ({
  getApiKey: jest.fn().mockResolvedValue('test-api-key'),
  invalidateApiKey: jest.fn(),
}));

import { apiClient } from '../mcp/http/api-client';
import { StoreService } from '../mcp/store';
import { DeleteOrderInput } from '../mcp/store/dto/delete-order.input';
import { GetOrderByIdInput } from '../mcp/store/dto/get-order-by-id.input';
import { PlaceOrderInput } from '../mcp/store/dto/place-order.input';
import type { StructuredToolErrorBody } from '../mcp/http/tool-error';

function makeInput<T extends object>(Ctor: new () => T, overrides: Partial<T>): T {
  return Object.assign(new Ctor(), overrides);
}

async function captureStructuredError(promise: Promise<unknown>): Promise<StructuredToolErrorBody> {
  try {
    await promise;
  } catch (error) {
    return JSON.parse((error as Error).message) as StructuredToolErrorBody;
  }
  throw new Error('Expected the store tool call to reject, but it resolved.');
}

// A single MockAdapter is shared across every describe block below: each
// `new MockAdapter(apiClient)` call replaces the axios instance's active
// adapter, so creating one per describe would orphan every earlier mock
// object (its handlers would no longer actually intercept requests).
const mock = new MockAdapter(apiClient);
const service = new StoreService();

afterEach(() => {
  mock.reset();
});

describe('StoreService.get_inventory', () => {
  it('returns the status-to-count map on success, including zero-count statuses', async () => {
    const inventory = { available: 3, pending: 0, sold: 7 };
    mock.onGet('/store/inventory').reply(200, inventory);

    const result = await service.get_inventory();

    expect(result).toEqual(inventory);
  });

  it('maps a 5xx API response to a retryable, transient structured error', async () => {
    mock.onGet('/store/inventory').reply(500, { statusCode: 500, message: 'Unexpected error' });

    const body = await captureStructuredError(service.get_inventory());

    expect(body.content.errorCategory).toBe('transient');
    expect(body.content.isRetryable).toBe(true);
  });

  it('maps a network/unreachable failure to a retryable, transient structured error', async () => {
    mock.onGet('/store/inventory').networkError();

    const body = await captureStructuredError(service.get_inventory());

    expect(body.content.errorCategory).toBe('transient');
    expect(body.content.isRetryable).toBe(true);
    expect(body.content.message).toMatch(/Could not reach the Pet Store API/);
  });
});

describe('StoreService.place_order', () => {
  it('places an order and returns the API response on success', async () => {
    const placed = {
      id: 10,
      petId: 198772,
      quantity: 2,
      status: 'placed',
      complete: false,
    };
    mock.onPost('/store/order').reply(200, placed);

    const result = await service.place_order(
      makeInput(PlaceOrderInput, { petId: 198772, quantity: 2 }),
    );

    expect(result).toEqual(placed);
    expect(mock.history.post[0].data).toBe(
      JSON.stringify({
        petId: 198772,
        quantity: 2,
        shipDate: undefined,
        status: undefined,
        complete: undefined,
      }),
    );
  });

  it('rejects a missing/invalid petId before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.place_order(makeInput(PlaceOrderInput, { quantity: 2 })),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.isRetryable).toBe(false);
    expect(body.content.message).toMatch(/petId is required/);
    expect(mock.history.post).toHaveLength(0);
  });

  it('rejects a non-positive quantity before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.place_order(makeInput(PlaceOrderInput, { petId: 1, quantity: 0 })),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.isRetryable).toBe(false);
    expect(body.content.message).toMatch(/quantity is required and must be a positive integer/);
    expect(mock.history.post).toHaveLength(0);
  });

  it('rejects an unrecognized status before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.place_order(
        makeInput(PlaceOrderInput, { petId: 1, quantity: 1, status: 'shipped' as never }),
      ),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.isRetryable).toBe(false);
    expect(body.content.message).toMatch(/status, if given, must be one of/);
    expect(mock.history.post).toHaveLength(0);
  });

  it('maps a 404 (unrecognized petId) to a non-retryable not_found structured error', async () => {
    mock.onPost('/store/order').reply(404, { statusCode: 404, message: 'Pet 999 not found' });

    const body = await captureStructuredError(
      service.place_order(makeInput(PlaceOrderInput, { petId: 999, quantity: 1 })),
    );

    expect(body.content.errorCategory).toBe('not_found');
    expect(body.content.isRetryable).toBe(false);
    expect(body.content.message).toMatch(/The requested resource could not be found/);
  });

  it('maps a 5xx API response to a retryable, transient structured error', async () => {
    mock.onPost('/store/order').reply(500, { statusCode: 500, message: 'Unexpected error' });

    const body = await captureStructuredError(
      service.place_order(makeInput(PlaceOrderInput, { petId: 1, quantity: 1 })),
    );

    expect(body.content.errorCategory).toBe('transient');
    expect(body.content.isRetryable).toBe(true);
  });
});

describe('StoreService.get_order_by_id', () => {
  it('returns the matching order on success', async () => {
    const order = { id: 10, petId: 198772, quantity: 2, status: 'approved', complete: false };
    mock.onGet('/store/order/10').reply(200, order);

    const result = await service.get_order_by_id(makeInput(GetOrderByIdInput, { orderId: 10 }));

    expect(result).toEqual(order);
  });

  it('rejects a missing/invalid orderId before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.get_order_by_id(makeInput(GetOrderByIdInput, {})),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.isRetryable).toBe(false);
    expect(body.content.message).toMatch(/orderId is required/);
    expect(mock.history.get).toHaveLength(0);
  });

  it('maps a 404 response to a non-retryable not_found structured error', async () => {
    mock.onGet('/store/order/999').reply(404, { statusCode: 404, message: 'Order 999 not found' });

    const body = await captureStructuredError(
      service.get_order_by_id(makeInput(GetOrderByIdInput, { orderId: 999 })),
    );

    expect(body.content.errorCategory).toBe('not_found');
    expect(body.content.isRetryable).toBe(false);
    expect(body.content.message).toMatch(/The requested order could not be found/);
  });
});

describe('StoreService.delete_order', () => {
  it('cancels the order and returns a deletion confirmation on success', async () => {
    mock.onDelete('/store/order/10').reply(200);

    const result = await service.delete_order(makeInput(DeleteOrderInput, { orderId: 10 }));

    expect(result).toEqual({ orderId: 10, deleted: true });
  });

  it('rejects a missing/invalid orderId before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.delete_order(makeInput(DeleteOrderInput, {})),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.isRetryable).toBe(false);
    expect(body.content.message).toMatch(/orderId is required/);
    expect(mock.history.delete).toHaveLength(0);
  });

  it('maps a 404 response to a non-retryable not_found structured error, not a false success', async () => {
    mock
      .onDelete('/store/order/999')
      .reply(404, { statusCode: 404, message: 'Order 999 not found' });

    const body = await captureStructuredError(
      service.delete_order(makeInput(DeleteOrderInput, { orderId: 999 })),
    );

    expect(body.content.errorCategory).toBe('not_found');
    expect(body.content.isRetryable).toBe(false);
  });

  it('reports not_found on a repeated cancellation of the same order', async () => {
    mock.onDelete('/store/order/1').replyOnce(200).onDelete('/store/order/1').reply(404, {
      statusCode: 404,
      message: 'Order 1 not found',
    });

    await service.delete_order(makeInput(DeleteOrderInput, { orderId: 1 }));
    const body = await captureStructuredError(
      service.delete_order(makeInput(DeleteOrderInput, { orderId: 1 })),
    );

    expect(body.content.errorCategory).toBe('not_found');
  });
});
