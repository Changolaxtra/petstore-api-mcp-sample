import { schema } from './json-schema';

export class FindPetsByTagsInput {
  @schema({
    type: 'array',
    items: { type: 'string' },
    minItems: 1,
    description:
      'One or more tag names to filter by. A pet matches if it carries any of these tags.',
  })
  tags!: string[];
}
