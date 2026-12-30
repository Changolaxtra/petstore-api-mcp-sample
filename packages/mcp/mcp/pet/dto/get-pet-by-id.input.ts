import { schema } from './json-schema';

export class GetPetByIdInput {
  @schema({
    type: 'integer',
    description: 'Id of the pet to fetch.',
  })
  petId!: number;
}
