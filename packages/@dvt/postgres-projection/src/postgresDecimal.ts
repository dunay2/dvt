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

function exactDecimal(
  type: Type | undefined
): Readonly<{ precision: number; scale: number }> | undefined {
  if (type?.kind.case !== 'decimal') return;
  const { precision, scale, typeVariationReference } = type.kind.value;
  if (typeVariationReference === 0 && isAdmittedPostgresDecimal(precision, scale))
    return { precision, scale };
  return undefined;
}

export function decimalSumScale(type: Type): number | undefined {
  return exactDecimal(type)?.scale;
}

/** Substrait arithmetic_decimal. Never silently trade fractional digits for overflow headroom. */
export function decimalArithmeticType(name: string, types: readonly Type[]): Type | null {
  const [a, b] = types.map(exactDecimal);
  if (!a || !b) return null;
  const product = name === 'multiply';
  const scale = product ? a.scale + b.scale : Math.max(a.scale, b.scale);
  const precision = product
    ? a.precision + b.precision + 1
    : scale + Math.max(a.precision - a.scale, b.precision - b.scale) + 1;
  if (precision > 38 && scale > 6) return null;
  return postgresDecimalType(Math.min(precision, 38), scale, true);
}

export function isDecimalSumOperand(type: Type): boolean {
  if (type.kind.case !== 'decimal') return false;
  const { precision, scale, typeVariationReference } = type.kind.value;
  return [precision > 0, precision <= 19, scale === 0, typeVariationReference === 0].every(Boolean);
}
