import { schema } from './json-schema';

export type FindPetsByStatusValue = 'available' | 'pending' | 'sold';

export class FindPetsByStatusInput {
  @schema({
    type: 'array',
    items: { type: 'string', enum: ['available', 'pending', 'sold'] },
    minItems: 1,
    description:
      'One or more pet statuses to filter by. Each value must be "available", "pending", or "sold".',
  })
  status!: FindPetsByStatusValue[];
}
