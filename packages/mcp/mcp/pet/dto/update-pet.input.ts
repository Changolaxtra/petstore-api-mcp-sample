import { Optional } from '@leanmcp/core';
import type {
  CreatePetCategoryInput,
  CreatePetStatus,
  CreatePetTagInput,
} from './create-pet.input';
import { schema } from './json-schema';

export class UpdatePetInput {
  @schema({
    type: 'integer',
    description: 'Id of the pet to update.',
  })
  id!: number;

  @schema({
    type: 'string',
    minLength: 1,
    description: 'Name of the pet, e.g. "Rex".',
  })
  name!: string;

  @schema({
    type: 'array',
    items: { type: 'string' },
    minItems: 1,
    description: "At least one photo URL for the pet. This replaces the pet's existing photoUrls.",
  })
  photoUrls!: string[];

  @Optional()
  @schema({
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Category name, e.g. "Dogs".' },
    },
    required: ['name'],
    description: 'Optional category this pet belongs to. Omitting it clears the existing category.',
  })
  category?: CreatePetCategoryInput;

  @Optional()
  @schema({
    type: 'array',
    items: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Tag name, e.g. "friendly".' },
      },
      required: ['name'],
    },
    description: 'Optional tags associated with this pet. Omitting it clears the existing tags.',
  })
  tags?: CreatePetTagInput[];

  @Optional()
  @schema({
    type: 'string',
    enum: ['available', 'pending', 'sold'],
    description: 'Status of the pet in the store. Omitting it clears the existing status.',
  })
  status?: CreatePetStatus;
}
