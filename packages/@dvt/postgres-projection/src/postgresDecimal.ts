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
