import { schema } from './json-schema';

export class GetOrderByIdInput {
  @schema({
    type: 'integer',
    description: 'Id of the order to fetch.',
  })
  orderId!: number;
}
