import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { isAdmittedPostgresDecimal } from '@dvt/contracts';

export { isAdmittedPostgresDecimal };

export function postgresDecimalType(precision: number, scale: number, nullable: boolean): Type {
  if (!isAdmittedPostgresDecimal(precision, scale))
    throw new Error('Unsupported PostgreSQL decimal shape.');
  const nullability = nullable ? Type_Nullability.NULLABLE : Type_Nullability.REQUIRED;
  return create(TypeSchema, {
    kind: { case: 'decimal', value: { precision, scale, nullability } },
  });
}

export function isWholeDecimal38(type: Type): boolean {
  if (type.kind.case !== 'decimal') return false;
  const { precision, scale, typeVariationReference } = type.kind.value;
  return [precision === 38, scale === 0, typeVariationReference === 0].every(Boolean);
}

export function isDecimalSumOperand(type: Type): boolean {
  if (type.kind.case !== 'decimal') return false;
  const { precision, scale, typeVariationReference } = type.kind.value;
  return [precision > 0, precision <= 19, scale === 0, typeVariationReference === 0].every(Boolean);
}

export function isWindowDecimalSumOperand(type: Type): boolean {
  return isDecimalSumOperand(type) || isWholeDecimal38(type);
}
