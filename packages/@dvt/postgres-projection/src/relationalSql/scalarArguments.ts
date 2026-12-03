/** PostgreSQL invocation guards; semantic analysis remains target-independent. */
import type { Expression_ScalarFunction } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import { isAdmittedPostgresDecimal } from '../postgresDecimal.js';

export type ScalarArgumentGuard = (types: readonly Type[]) => boolean;
export const valuesOnly = (fn: Expression_ScalarFunction): boolean =>
  fn.arguments.every((arg) => arg.argType.case === 'value');
export const sameType =
  (kind: 'string' | 'bool' | 'i64' | 'fp64'): ScalarArgumentGuard =>
  (types) =>
    types.every((type) => type.kind.case === kind);
export const comparable: ScalarArgumentGuard = (types) => {
  const first = types[0]?.kind.case;
  return (
    first != null &&
    ['string', 'i32', 'i64', 'fp64', 'bool', 'precisionTimestampTz'].includes(first) &&
    types.every((type) => type.kind.case === first)
  );
};
/** Reading a value or testing NULL needs no numeric comparison or arithmetic semantics. */
export function isNullTestable(type: Type): boolean {
  const kind = type.kind;
  if (kind.case === 'i32') return kind.value.typeVariationReference === 0;
  if (kind.case !== 'decimal') return comparable([type]);
  const { precision, scale, typeVariationReference } = kind.value;
  return typeVariationReference === 0 && isAdmittedPostgresDecimal(precision, scale);
}
type ScalarArgument = Expression_ScalarFunction['arguments'][number]['argType'];

function stringLiteral(argument: ScalarArgument): string | undefined {
  if (argument.case !== 'value') return undefined;
  const expression = argument.value.rexType;
  if (expression.case !== 'literal') return undefined;
  const literal = expression.value.literalType;
  return literal.case === 'string' ? literal.value : undefined;
}

export function utcYear(fn: Expression_ScalarFunction): boolean {
  if (fn.arguments.length !== 3) return false;
  const [component, timestamp, timezone] = fn.arguments;
  if (component!.argType.case !== 'enum' || component!.argType.value !== 'YEAR') return false;
  return timestamp!.argType.case === 'value' && stringLiteral(timezone!.argType) === 'UTC';
}
