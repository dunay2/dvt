/** Derive a conditional's type from its ordered conditions, branches and fallback. */
import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';

import { invalidSchema, isSchemaTypeNullable, withSchemaNullability } from './schemaTypes.js';

function normalized(type: Type): Type {
  return withSchemaNullability({ type, sourceFieldIds: [] }, false).type;
}

export function deriveConditionalType(types: readonly Type[]): Type {
  const first = types[1] ?? invalidSchema('Conditional requires at least one branch.');
  const branchType = normalized(first);
  const branches = types.filter((_type, index) => index % 2 === 1 || index === types.length - 1);
  const conditions = types.filter((_type, index) => index % 2 === 0 && index < types.length - 1);
  if (conditions.some(({ kind }) => kind.case !== 'bool'))
    return invalidSchema('Conditional requires Boolean predicates.');
  if (branches.some((type) => !equals(TypeSchema, branchType, normalized(type))))
    return invalidSchema('Conditional branches require matching output types.');
  return withSchemaNullability(
    { type: branchType, sourceFieldIds: [] },
    branches.some(isSchemaTypeNullable)
  ).type;
}
