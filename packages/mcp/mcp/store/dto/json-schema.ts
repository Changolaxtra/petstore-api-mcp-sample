import { SchemaConstraint } from '@leanmcp/core';

/**
 * @SchemaConstraint only types minLength/maxLength/minimum/maximum/pattern/
 * enum/description/default/type in its public signature, but the decorator
 * merges whatever object it's given into the generated JSON Schema — so
 * `items`/`properties` below are deliberately passed through a cast rather
 * than left to runtime type inference, which only reads the real .ts source
 * (absent from the compiled Docker image) and otherwise degrades array/
 * object fields to untyped generics.
 */
export type JsonSchemaConstraint = Parameters<typeof SchemaConstraint>[0] & Record<string, unknown>;

export function schema(constraints: JsonSchemaConstraint): PropertyDecorator {
  return SchemaConstraint(constraints as Parameters<typeof SchemaConstraint>[0]);
}
