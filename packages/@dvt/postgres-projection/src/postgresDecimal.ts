import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { isAdmittedPostgresDecimal } from '@dvt/contracts';

export { isAdmittedPostgresDecimal };

const integerDigits = new Map([
  ['i32', 10],
  ['i64', 19],
]);

export function postgresIntegerDigits(type: Type): number | undefined {
  return integerDigits.get(type.kind.case ?? '');
}

/** Numeric casts preserve integer domains and flag any possible overflow on decimal narrowing. */
export function decimalCastRisk(
  source: Type,
  target: Type
): Readonly<{ mayRejectValue: boolean }> | null {
  const result = exactDecimal(target);
  if (!result) return null;
  const whole = result.precision - result.scale;
  const digits = postgresIntegerDigits(source);
  if (digits != null) return whole >= digits ? { mayRejectValue: false } : null;
  const prior = exactDecimal(source);
  if (!prior) return null;
  const before = prior.precision - prior.scale;
  if (before !== whole) return { mayRejectValue: whole < before };
  if (prior.scale === result.scale) return null;
  // Rounding can add a carry when the available whole digits stay fixed.
  return { mayRejectValue: result.scale < prior.scale };
}

export function postgresDecimalType(precision: number, scale: number, nullable: boolean): Type {
  if (!isAdmittedPostgresDecimal(precision, scale))
    throw new Error('Unsupported PostgreSQL decimal shape.');
  const nullability = nullable ? Type_Nullability.NULLABLE : Type_Nullability.REQUIRED;
  return create(TypeSchema, {
    kind: { case: 'decimal', value: { precision, scale, nullability } },
  });
}

export function exactDecimal(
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
