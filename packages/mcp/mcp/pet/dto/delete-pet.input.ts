import { schema } from './json-schema';

export class DeletePetInput {
  @schema({
    type: 'integer',
    description: 'Id of the pet to delete. This permanently removes the pet record.',
  })
  petId!: number;
}
