import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';

/** The pinned Substrait decimal is a signed 128-bit number with fixed precision and scale. */
export function isAdmittedPostgresDecimal(precision: number, scale: number): boolean {
  return (
    Number.isInteger(precision) &&
    Number.isInteger(scale) &&
    precision >= 1 &&
    precision <= 38 &&
    scale >= 0 &&
    scale <= precision
  );
}

export function postgresDecimalType(precision: number, scale: number, nullable: boolean): Type {
  if (!isAdmittedPostgresDecimal(precision, scale))
    throw new Error('Unsupported PostgreSQL decimal shape.');
  const nullability = nullable ? Type_Nullability.NULLABLE : Type_Nullability.REQUIRED;
  return create(TypeSchema, {
    kind: { case: 'decimal', value: { precision, scale, nullability } },
  });
}
