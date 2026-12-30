import MockAdapter from 'axios-mock-adapter';

jest.mock('../mcp/http/auth', () => ({
  getApiKey: jest.fn().mockResolvedValue('test-api-key'),
  invalidateApiKey: jest.fn(),
}));

import { apiClient } from '../mcp/http/api-client';
import { PetService } from '../mcp/pet';
import { CreatePetInput } from '../mcp/pet/dto/create-pet.input';
import { DeletePetInput } from '../mcp/pet/dto/delete-pet.input';
import { FindPetsByStatusInput } from '../mcp/pet/dto/find-pets-by-status.input';
import { FindPetsByTagsInput } from '../mcp/pet/dto/find-pets-by-tags.input';
import { GetPetByIdInput } from '../mcp/pet/dto/get-pet-by-id.input';
import { UpdatePetInput } from '../mcp/pet/dto/update-pet.input';
import type { StructuredToolErrorBody } from '../mcp/http/tool-error';

function input(overrides: Partial<CreatePetInput>): CreatePetInput {
  return Object.assign(new CreatePetInput(), overrides);
}

function makeInput<T extends object>(Ctor: new () => T, overrides: Partial<T>): T {
  return Object.assign(new Ctor(), overrides);
}

async function captureStructuredError(promise: Promise<unknown>): Promise<StructuredToolErrorBody> {
  try {
    await promise;
  } catch (error) {
    return JSON.parse((error as Error).message) as StructuredToolErrorBody;
  }
  throw new Error('Expected create_pet to reject, but it resolved.');
}

// A single MockAdapter is shared across every describe block below: each
// `new MockAdapter(apiClient)` call replaces the axios instance's active
// adapter, so creating one per describe would orphan every earlier mock
// object (its handlers would no longer actually intercept requests).
const mock = new MockAdapter(apiClient);
const service = new PetService();

afterEach(() => {
  mock.reset();
});

describe('PetService.create_pet', () => {
  it('creates a pet and returns the API response on success', async () => {
    const created = {
      id: 1,
      name: 'Rex',
      photoUrls: ['https://example.com/rex.jpg'],
      status: 'available',
    };
    mock.onPost('/pet').reply(200, created);

    const result = await service.create_pet(
      input({ name: 'Rex', photoUrls: ['https://example.com/rex.jpg'] }),
    );

    expect(result).toEqual(created);
    expect(mock.history.post[0].headers?.api_key).toBe('test-api-key');
  });

  it('rejects a missing name before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.create_pet(input({ name: '', photoUrls: ['https://example.com/x.jpg'] })),
    );

    expect(body).toEqual({
      isError: true,
      content: {
        errorCategory: 'validation',
        isRetryable: false,
        message: expect.stringContaining('name is required'),
        attempted_query: expect.stringContaining('create_pet'),
        partial_results: null,
      },
    });
    expect(mock.history.post).toHaveLength(0);
  });

  it('rejects empty photoUrls before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.create_pet(input({ name: 'Rex', photoUrls: [] })),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.isRetryable).toBe(false);
    expect(body.content.message).toMatch(/photoUrls entry is required/);
    expect(mock.history.post).toHaveLength(0);
  });

  it('maps a 4xx API response to a non-retryable structured error', async () => {
    mock.onPost('/pet').reply(400, { statusCode: 400, message: 'name should not be empty' });

    const body = await captureStructuredError(
      service.create_pet(input({ name: 'Rex', photoUrls: ['https://example.com/x.jpg'] })),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.isRetryable).toBe(false);
    expect(body.content.message).toMatch(/rejected the request \(status 400\)/);
  });

  it('maps a 5xx API response to a retryable, transient structured error', async () => {
    mock.onPost('/pet').reply(500, { statusCode: 500, message: 'Unexpected error' });

    const body = await captureStructuredError(
      service.create_pet(input({ name: 'Rex', photoUrls: ['https://example.com/x.jpg'] })),
    );

    expect(body.content.errorCategory).toBe('transient');
    expect(body.content.isRetryable).toBe(true);
    expect(body.content.message).toMatch(/failed to process the request \(status 500\)/);
    expect(body.content.partial_results).toBeNull();
  });

  it('maps a network/unreachable failure to a retryable, transient structured error', async () => {
    mock.onPost('/pet').networkError();

    const body = await captureStructuredError(
      service.create_pet(input({ name: 'Rex', photoUrls: ['https://example.com/x.jpg'] })),
    );

    expect(body.content.errorCategory).toBe('transient');
    expect(body.content.isRetryable).toBe(true);
    expect(body.content.message).toMatch(/Could not reach the Pet Store API/);
  });
});

describe('PetService.update_pet', () => {
  it('replaces a pet and returns the API response on success', async () => {
    const updated = {
      id: 1,
      name: 'Rex',
      photoUrls: ['https://example.com/rex.jpg'],
      status: 'sold',
    };
    mock.onPut('/pet').reply(200, updated);

    const result = await service.update_pet(
      makeInput(UpdatePetInput, {
        id: 1,
        name: 'Rex',
        photoUrls: ['https://example.com/rex.jpg'],
        status: 'sold',
      }),
    );

    expect(result).toEqual(updated);
    expect(mock.history.put[0].headers?.api_key).toBe('test-api-key');
  });

  it('rejects a missing id before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.update_pet(
        makeInput(UpdatePetInput, { name: 'Rex', photoUrls: ['https://example.com/x.jpg'] }),
      ),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.message).toMatch(/id is required/);
    expect(mock.history.put).toHaveLength(0);
  });

  it('rejects a missing name before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.update_pet(
        makeInput(UpdatePetInput, { id: 1, name: '', photoUrls: ['https://example.com/x.jpg'] }),
      ),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.message).toMatch(/name is required/);
    expect(mock.history.put).toHaveLength(0);
  });

  it('rejects empty photoUrls before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.update_pet(makeInput(UpdatePetInput, { id: 1, name: 'Rex', photoUrls: [] })),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.message).toMatch(/photoUrls entry is required/);
    expect(mock.history.put).toHaveLength(0);
  });

  it('maps a 404 response to a non-retryable not_found structured error', async () => {
    mock.onPut('/pet').reply(404, { statusCode: 404, message: 'Pet 999 not found' });

    const body = await captureStructuredError(
      service.update_pet(
        makeInput(UpdatePetInput, {
          id: 999,
          name: 'Rex',
          photoUrls: ['https://example.com/x.jpg'],
        }),
      ),
    );

    expect(body.content.errorCategory).toBe('not_found');
    expect(body.content.isRetryable).toBe(false);
  });

  it('maps a 5xx API response to a retryable, transient structured error', async () => {
    mock.onPut('/pet').reply(500, { statusCode: 500, message: 'Unexpected error' });

    const body = await captureStructuredError(
      service.update_pet(
        makeInput(UpdatePetInput, { id: 1, name: 'Rex', photoUrls: ['https://example.com/x.jpg'] }),
      ),
    );

    expect(body.content.errorCategory).toBe('transient');
    expect(body.content.isRetryable).toBe(true);
  });
});

describe('PetService.get_pet_by_id', () => {
  it('returns the matching pet on success', async () => {
    const pet = { id: 1, name: 'Rex', photoUrls: ['https://example.com/rex.jpg'] };
    mock.onGet('/pet/1').reply(200, pet);

    const result = await service.get_pet_by_id(makeInput(GetPetByIdInput, { petId: 1 }));

    expect(result).toEqual(pet);
    expect(mock.history.get[0].headers?.api_key).toBe('test-api-key');
  });

  it('rejects a missing petId before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.get_pet_by_id(makeInput(GetPetByIdInput, {})),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.message).toMatch(/petId is required/);
    expect(mock.history.get).toHaveLength(0);
  });

  it('maps a 404 response to a non-retryable not_found structured error', async () => {
    mock.onGet('/pet/999').reply(404, { statusCode: 404, message: 'Pet 999 not found' });

    const body = await captureStructuredError(
      service.get_pet_by_id(makeInput(GetPetByIdInput, { petId: 999 })),
    );

    expect(body.content.errorCategory).toBe('not_found');
    expect(body.content.isRetryable).toBe(false);
  });
});

describe('PetService.find_pets_by_status', () => {
  it('returns matching pets for one status', async () => {
    const pets = [{ id: 1, name: 'Rex', photoUrls: [], status: 'available' }];
    mock.onGet('/pet/findByStatus').reply(200, pets);

    const result = await service.find_pets_by_status(
      makeInput(FindPetsByStatusInput, { status: ['available'] }),
    );

    expect(result).toEqual({ pets });
    expect(mock.history.get[0].params).toEqual({ status: 'available' });
  });

  it('joins multiple statuses into a single comma-separated query value', async () => {
    mock.onGet('/pet/findByStatus').reply(200, []);

    await service.find_pets_by_status(
      makeInput(FindPetsByStatusInput, { status: ['available', 'pending'] }),
    );

    expect(mock.history.get[0].params).toEqual({ status: 'available,pending' });
  });

  it('returns an empty array when nothing matches', async () => {
    mock.onGet('/pet/findByStatus').reply(200, []);

    const result = await service.find_pets_by_status(
      makeInput(FindPetsByStatusInput, { status: ['sold'] }),
    );

    expect(result).toEqual({ pets: [] });
  });

  it('rejects an unrecognized status before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.find_pets_by_status(makeInput(FindPetsByStatusInput, { status: ['lost'] as never })),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.message).toMatch(/unrecognized value/);
    expect(mock.history.get).toHaveLength(0);
  });

  it('rejects an empty status list before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.find_pets_by_status(makeInput(FindPetsByStatusInput, { status: [] })),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(mock.history.get).toHaveLength(0);
  });
});

describe('PetService.find_pets_by_tags', () => {
  it('returns matching pets and joins tags into a comma-separated query value', async () => {
    const pets = [{ id: 1, name: 'Rex', photoUrls: [], tags: [{ name: 'friendly' }] }];
    mock.onGet('/pet/findByTags').reply(200, pets);

    const result = await service.find_pets_by_tags(
      makeInput(FindPetsByTagsInput, { tags: ['friendly', 'small'] }),
    );

    expect(result).toEqual({ pets });
    expect(mock.history.get[0].params).toEqual({ tags: 'friendly,small' });
  });

  it('returns an empty array when nothing matches', async () => {
    mock.onGet('/pet/findByTags').reply(200, []);

    const result = await service.find_pets_by_tags(
      makeInput(FindPetsByTagsInput, { tags: ['nonexistent'] }),
    );

    expect(result).toEqual({ pets: [] });
  });

  it('rejects an empty tags list before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(
      service.find_pets_by_tags(makeInput(FindPetsByTagsInput, { tags: [] })),
    );

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.message).toMatch(/tags is required/);
    expect(mock.history.get).toHaveLength(0);
  });
});

describe('PetService.delete_pet', () => {
  it('deletes the pet and returns a deletion confirmation on success', async () => {
    mock.onDelete('/pet/1').reply(200);

    const result = await service.delete_pet(makeInput(DeletePetInput, { petId: 1 }));

    expect(result).toEqual({ petId: 1, deleted: true });
    expect(mock.history.delete[0].headers?.api_key).toBe('test-api-key');
  });

  it('rejects a missing petId before calling the API, with a structured validation error', async () => {
    const body = await captureStructuredError(service.delete_pet(makeInput(DeletePetInput, {})));

    expect(body.content.errorCategory).toBe('validation');
    expect(body.content.message).toMatch(/petId is required/);
    expect(mock.history.delete).toHaveLength(0);
  });

  it('maps a 404 response to a non-retryable not_found structured error, not a false success', async () => {
    mock.onDelete('/pet/999').reply(404, { statusCode: 404, message: 'Pet 999 not found' });

    const body = await captureStructuredError(
      service.delete_pet(makeInput(DeletePetInput, { petId: 999 })),
    );

    expect(body.content.errorCategory).toBe('not_found');
    expect(body.content.isRetryable).toBe(false);
  });

  it('reports not_found on a repeated delete of the same pet', async () => {
    mock.onDelete('/pet/1').replyOnce(200).onDelete('/pet/1').reply(404, {
      statusCode: 404,
      message: 'Pet 1 not found',
    });

    await service.delete_pet(makeInput(DeletePetInput, { petId: 1 }));
    const body = await captureStructuredError(
      service.delete_pet(makeInput(DeletePetInput, { petId: 1 })),
    );

    expect(body.content.errorCategory).toBe('not_found');
  });
});

describe('PetService.pet_status_values', () => {
  it('returns exactly the three known pet status values', () => {
    const result = service.pet_status_values();

    expect(result).toEqual({ values: ['available', 'pending', 'sold'] });
  });

  it('returns an identical result across repeated calls, with no network call made', () => {
    const first = service.pet_status_values();
    const second = service.pet_status_values();

    expect(second).toEqual(first);
    expect(mock.history.get).toHaveLength(0);
    expect(mock.history.post).toHaveLength(0);
  });
});
