import { schema } from './json-schema';

export class DeleteOrderInput {
  @schema({
    type: 'integer',
    description: 'Id of the order to cancel. This permanently removes the order record.',
  })
  orderId!: number;
}
