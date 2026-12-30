import { Resource, Tool } from '@leanmcp/core';
import { apiClient } from '../http/api-client';
import { throwApiCallError } from '../http/error-mapper';
import { throwStructuredError } from '../http/tool-error';
import { CreatePetInput } from './dto/create-pet.input';
import { DeletePetInput } from './dto/delete-pet.input';
import { FindPetsByStatusInput } from './dto/find-pets-by-status.input';
import { FindPetsByTagsInput } from './dto/find-pets-by-tags.input';
import { GetPetByIdInput } from './dto/get-pet-by-id.input';
import { UpdatePetInput } from './dto/update-pet.input';
import type { components } from '../http/types.generated';

type Pet = components['schemas']['Pet'];

const KNOWN_PET_STATUSES = ['available', 'pending', 'sold'] as const;

interface DeletePetResult {
  petId: number;
  deleted: true;
}

// The MCP protocol's CallToolResult.structuredContent must be a JSON object
// (the SDK types it as a string-keyed record), never a bare array — so
// list-returning tools wrap their Pet[] in an object rather than returning
// the array directly.
interface FindPetsResult {
  pets: Pet[];
}

interface PetStatusValuesResult {
  values: readonly string[];
}

function describeAttempt(input: CreatePetInput): string {
  return `create_pet(name=${JSON.stringify(input.name ?? null)})`;
}

function validateCreatePetInput(input: CreatePetInput, attemptedQuery: string): void {
  if (typeof input.name !== 'string' || input.name.trim().length === 0) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'name is required and must be non-empty.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
  if (!Array.isArray(input.photoUrls)) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'photoUrls is required and must be an array of URLs.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
  const hasPhotoUrl = input.photoUrls.some(
    (url) => typeof url === 'string' && url.trim().length > 0,
  );
  if (!hasPhotoUrl) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'at least one non-empty photoUrls entry is required.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
}

function describeGetPetByIdAttempt(input: GetPetByIdInput): string {
  return `get_pet_by_id(petId=${JSON.stringify(input.petId ?? null)})`;
}

function validateGetPetByIdInput(input: GetPetByIdInput, attemptedQuery: string): void {
  if (typeof input.petId !== 'number' || !Number.isInteger(input.petId)) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'petId is required and must be an integer.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
}

function describeFindPetsByStatusAttempt(input: FindPetsByStatusInput): string {
  return `find_pets_by_status(status=${JSON.stringify(input.status ?? null)})`;
}

function validateFindPetsByStatusInput(input: FindPetsByStatusInput, attemptedQuery: string): void {
  if (!Array.isArray(input.status) || input.status.length === 0) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'status is required and must be a non-empty array.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
  const unrecognized = input.status.filter(
    (value) => !(KNOWN_PET_STATUSES as readonly string[]).includes(value),
  );
  if (unrecognized.length > 0) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: `status contains unrecognized value(s) ${JSON.stringify(unrecognized)}; valid values are ${KNOWN_PET_STATUSES.join(', ')}.`,
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
}

function describeFindPetsByTagsAttempt(input: FindPetsByTagsInput): string {
  return `find_pets_by_tags(tags=${JSON.stringify(input.tags ?? null)})`;
}

function validateFindPetsByTagsInput(input: FindPetsByTagsInput, attemptedQuery: string): void {
  if (!Array.isArray(input.tags) || input.tags.length === 0) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'tags is required and must be a non-empty array.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
  const hasNonEmptyTag = input.tags.some((tag) => typeof tag === 'string' && tag.trim().length > 0);
  if (!hasNonEmptyTag) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'at least one non-empty tags entry is required.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
}

function describeUpdatePetAttempt(input: UpdatePetInput): string {
  return `update_pet(id=${JSON.stringify(input.id ?? null)}, name=${JSON.stringify(input.name ?? null)})`;
}

function validateUpdatePetInput(input: UpdatePetInput, attemptedQuery: string): void {
  if (typeof input.id !== 'number' || !Number.isInteger(input.id)) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'id is required and must be an integer.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
  if (typeof input.name !== 'string' || input.name.trim().length === 0) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'name is required and must be non-empty.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
  if (!Array.isArray(input.photoUrls)) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'photoUrls is required and must be an array of URLs.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
  const hasPhotoUrl = input.photoUrls.some(
    (url) => typeof url === 'string' && url.trim().length > 0,
  );
  if (!hasPhotoUrl) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'at least one non-empty photoUrls entry is required.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
}

function describeDeletePetAttempt(input: DeletePetInput): string {
  return `delete_pet(petId=${JSON.stringify(input.petId ?? null)})`;
}

function validateDeletePetInput(input: DeletePetInput, attemptedQuery: string): void {
  if (typeof input.petId !== 'number' || !Number.isInteger(input.petId)) {
    throwStructuredError({
      errorCategory: 'validation',
      isRetryable: false,
      message: 'petId is required and must be an integer.',
      attempted_query: attemptedQuery,
      partial_results: null,
    });
  }
}

export class PetService {
  @Tool({
    description:
      'Creates a new pet record in the Pet Store. Requires a name and at least one photo URL; category, tags, and status are optional.',
    inputClass: CreatePetInput,
  })
  async create_pet(input: CreatePetInput): Promise<Pet> {
    const attemptedQuery = describeAttempt(input);

    // LeanMCP's stateless HTTP mode does not reliably gate calls on the
    // advertised JSON Schema before invoking this method, so input shape is
    // re-validated defensively here rather than assumed.
    validateCreatePetInput(input, attemptedQuery);

    try {
      const response = await apiClient.post<Pet>('/pet', {
        name: input.name.trim(),
        photoUrls: input.photoUrls,
        category: input.category,
        tags: input.tags,
        status: input.status,
      });
      return response.data;
    } catch (error) {
      throwApiCallError(error, attemptedQuery, 'pet');
    }
  }

  @Tool({
    description:
      "Replaces an existing pet's full record in the Pet Store. Requires the pet's id, name, and at least one photo URL; category, tags, and status are optional. This replaces the entire record — any attribute not included is not preserved from the previous record.",
    inputClass: UpdatePetInput,
  })
  async update_pet(input: UpdatePetInput): Promise<Pet> {
    const attemptedQuery = describeUpdatePetAttempt(input);
    validateUpdatePetInput(input, attemptedQuery);

    try {
      const response = await apiClient.put<Pet>('/pet', {
        id: input.id,
        name: input.name.trim(),
        photoUrls: input.photoUrls,
        category: input.category,
        tags: input.tags,
        status: input.status,
      });
      return response.data;
    } catch (error) {
      throwApiCallError(error, attemptedQuery, 'pet');
    }
  }

  @Tool({
    description: "Fetches a single pet's current details by id from the Pet Store.",
    inputClass: GetPetByIdInput,
  })
  async get_pet_by_id(input: GetPetByIdInput): Promise<Pet> {
    const attemptedQuery = describeGetPetByIdAttempt(input);
    validateGetPetByIdInput(input, attemptedQuery);

    try {
      const response = await apiClient.get<Pet>(`/pet/${input.petId}`);
      return response.data;
    } catch (error) {
      throwApiCallError(error, attemptedQuery, 'pet');
    }
  }

  @Tool({
    description:
      'Lists pets in the Pet Store currently in one or more of the given statuses (available, pending, sold).',
    inputClass: FindPetsByStatusInput,
  })
  async find_pets_by_status(input: FindPetsByStatusInput): Promise<FindPetsResult> {
    const attemptedQuery = describeFindPetsByStatusAttempt(input);
    validateFindPetsByStatusInput(input, attemptedQuery);

    try {
      const response = await apiClient.get<Pet[]>('/pet/findByStatus', {
        params: { status: input.status.join(',') },
      });
      return { pets: response.data };
    } catch (error) {
      throwApiCallError(error, attemptedQuery, 'pet');
    }
  }

  @Tool({
    description: 'Lists pets in the Pet Store carrying at least one of the given tags.',
    inputClass: FindPetsByTagsInput,
  })
  async find_pets_by_tags(input: FindPetsByTagsInput): Promise<FindPetsResult> {
    const attemptedQuery = describeFindPetsByTagsAttempt(input);
    validateFindPetsByTagsInput(input, attemptedQuery);

    try {
      const response = await apiClient.get<Pet[]>('/pet/findByTags', {
        params: { tags: input.tags.join(',') },
      });
      return { pets: response.data };
    } catch (error) {
      throwApiCallError(error, attemptedQuery, 'pet');
    }
  }

  @Tool({
    description:
      'Permanently deletes a pet record from the Pet Store by id. This cannot be undone.',
    inputClass: DeletePetInput,
  })
  async delete_pet(input: DeletePetInput): Promise<DeletePetResult> {
    const attemptedQuery = describeDeletePetAttempt(input);
    validateDeletePetInput(input, attemptedQuery);

    try {
      await apiClient.delete(`/pet/${input.petId}`);
      return { petId: input.petId, deleted: true };
    } catch (error) {
      throwApiCallError(error, attemptedQuery, 'pet');
    }
  }

  @Resource({
    description: 'Static reference list of the valid Pet Store pet status values.',
    mimeType: 'application/json',
    uri: 'petstore://pet-status-values',
  })
  pet_status_values(): PetStatusValuesResult {
    return { values: KNOWN_PET_STATUSES };
  }
}
