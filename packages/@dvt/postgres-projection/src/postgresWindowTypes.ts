/** Preserve admitted PostgreSQL operand types when deriving window results. */
import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { clone } from '@bufbuild/protobuf';

import { postgresOutputType } from './postgresOutputType.js';

export function lagResultType(operand: Type): Type | null {
  if (postgresOutputType(operand) == null) return null;
  const result = clone(TypeSchema, operand);
  const value = result.kind.value;
  if (value == null || !('nullability' in value)) return null;
  value.nullability = Type_Nullability.NULLABLE;
  return result;
}
