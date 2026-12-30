import { Optional } from '@leanmcp/core';
import { schema } from './json-schema';

export type PlaceOrderStatus = 'placed' | 'approved' | 'delivered';

export class PlaceOrderInput {
  @schema({
    type: 'integer',
    description: 'Id of the pet to order.',
  })
  petId!: number;

  @schema({
    type: 'integer',
    minimum: 1,
    description: 'Number of this pet to order. Must be a positive integer.',
  })
  quantity!: number;

  @Optional()
  @schema({
    type: 'string',
    description: 'Optional ISO 8601 date-time the order is expected to ship.',
  })
  shipDate?: string;

  @Optional()
  @schema({
    type: 'string',
    enum: ['placed', 'approved', 'delivered'],
    description: 'Optional order status. Defaults to "placed" if omitted.',
  })
  status?: PlaceOrderStatus;

  @Optional()
  @schema({
    type: 'boolean',
    description:
      'Optional flag indicating whether the order is complete. Defaults to false if omitted.',
  })
  complete?: boolean;
}
