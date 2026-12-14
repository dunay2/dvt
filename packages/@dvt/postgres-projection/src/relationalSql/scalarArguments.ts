/** PostgreSQL invocation guards; semantic analysis remains target-independent. */
import type { Expression_ScalarFunction } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { findAdmittedDvtSubstraitScalarFunction } from '@dvt/contracts';

import { postgresOutputType } from '../postgresOutputType.js';

export type ScalarArgumentGuard = (types: readonly Type[]) => boolean;
export const valuesOnly = (fn: Expression_ScalarFunction): boolean =>
  fn.arguments.every((arg) => arg.argType.case === 'value');
export const sameType =
  (kind: 'string' | 'bool' | 'i32' | 'i64' | 'fp64'): ScalarArgumentGuard =>
  (types) =>
    types.every((type) => type.kind.case === kind);
const orderable = [
  'bool',
  'i16',
  'i32',
  'i64',
  'fp32',
  'fp64',
  'decimal',
  'string',
  'fixedChar',
  'varchar',
  'binary',
  'uuid',
  'date',
  'precisionTimestamp',
  'precisionTimestampTz',
] as const satisfies readonly Type['kind']['case'][];
export type PostgresComparableKind = (typeof orderable)[number];
const orderableKinds: ReadonlySet<Type['kind']['case']> = new Set(orderable);
function isOrderableKind(kind: Type['kind']['case']): kind is PostgresComparableKind {
  return orderableKinds.has(kind);
}
export function postgresComparableType(type: Type): PostgresComparableKind | null {
  const kind = type.kind.case;
  return isOrderableKind(kind) && postgresOutputType(type) != null ? kind : null;
}
export const comparable: ScalarArgumentGuard = (types) => {
  const first = types[0] && postgresOutputType(types[0]);
  return first != null && types.every((type) => postgresOutputType(type) === first);
};

export function haveSamePostgresComparisonType(left: Type, right: Type | undefined): boolean {
  return right != null && comparable([left, right]);
}

export function postgresEqualityComparisonKey(type: Type): string | null {
  const identity = { urn: 'extension:io.substrait:functions_comparison', name: 'equal' };
  return findAdmittedDvtSubstraitScalarFunction(identity) == null ? null : postgresOutputType(type);
}

export function canComparePostgresFields(left: Type, right: Type): boolean {
  const key = postgresEqualityComparisonKey(left);
  return key != null && key === postgresOutputType(right);
}
export function isNullTestable(type: Type): boolean {
  return postgresOutputType(type) != null;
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
