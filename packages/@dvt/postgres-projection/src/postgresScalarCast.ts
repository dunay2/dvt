/** Admit explicit PostgreSQL casts over the pinned Substrait scalar profile. */
import {
  ExpressionSchema,
  Expression_Cast_FailureBehavior,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';

import { pgString, type PostgresAstNode } from './postgresAst.js';
import { resolvePostgresFieldType, sourceFieldType } from './postgresInputType.js';
import { materializePostgresOutput, postgresOutputType } from './postgresOutputType.js';

const names = { string: 'text', i32: 'integer', i64: 'bigint' } as const;
type CastKind = keyof typeof names;
const typeAliases = new Map<string, CastKind>([
  ['string', 'string'],
  ['text', 'string'],
  ['i32', 'i32'],
  ['int4', 'i32'],
  ['integer', 'i32'],
  ['i64', 'i64'],
  ['int8', 'i64'],
  ['bigint', 'i64'],
]);
const integerDigits = new Map([
  ['i32', 10],
  ['i64', 19],
]);

export function postgresIntegerDigits(type: Type): number | undefined {
  return integerDigits.get(type.kind.case ?? '');
}

export function postgresCastTypeName(type: Type | undefined): string | undefined {
  const kind = type?.kind;
  switch (kind?.case) {
    case 'decimal':
      return postgresOutputType(type!) ?? undefined;
    case 'string':
    case 'i32':
    case 'i64':
      return kind.value.typeVariationReference === 0 ? names[kind.case] : undefined;
    default:
      return undefined;
  }
}

export function resolvePostgresScalarCast(
  source: string,
  target: string
): Readonly<{ type: Type; sqlType: string; mayRejectValue: boolean }> | null {
  const sourceType = resolvePostgresFieldType(source, true);
  if (sourceType.kind.case === 'decimal') return decimalCast(sourceType.kind.value, target);
  const digits = postgresIntegerDigits(sourceType);
  const decimal = digits == null ? null : widenIntegerToDecimal(target, digits);
  return decimal ?? primitiveCast(source, target);
}

function primitiveCast(
  source: string,
  target: string
): ReturnType<typeof resolvePostgresScalarCast> {
  const from = typeAliases.get(source.trim().toLowerCase());
  const to = typeAliases.get(target.trim().toLowerCase());
  if (from == null || to == null) return null;
  if (from === to) return null;
  return {
    type: sourceFieldType(to, true),
    sqlType: names[to],
    mayRejectValue: to !== 'string' && from !== 'i32',
  };
}

function widenIntegerToDecimal(
  target: string,
  digits: number
): ReturnType<typeof resolvePostgresScalarCast> {
  const type = resolvePostgresFieldType(target, true);
  if (type.kind.case !== 'decimal') return null;
  const { precision, scale } = type.kind.value;
  if (precision - scale < digits) return null;
  return { type, sqlType: postgresOutputType(type)!, mayRejectValue: false };
}

function decimalCast(
  source: { precision: number; scale: number },
  target: string
): ReturnType<typeof resolvePostgresScalarCast> {
  const type = resolvePostgresFieldType(target, true);
  if (type.kind.case !== 'decimal') return null;
  const { precision, scale } = type.kind.value;
  if (source.precision === precision && source.scale === scale) return null;
  const wholeDigits = precision - scale;
  const sourceWholeDigits = source.precision - source.scale;
  const mayRejectValue =
    wholeDigits < sourceWholeDigits || (wholeDigits === sourceWholeDigits && scale < source.scale);
  return { type, sqlType: postgresOutputType(type)!, mayRejectValue };
}

export function buildPostgresScalarCast(input: Expression, type: Type): Expression {
  return create(ExpressionSchema, {
    rexType: {
      case: 'cast',
      value: { input, type, failureBehavior: Expression_Cast_FailureBehavior.THROW_EXCEPTION },
    },
  });
}

export function lowerPostgresScalarCast(
  cast: Extract<Expression['rexType'], { case: 'cast' }>['value'],
  input: Readonly<{ ast: PostgresAstNode; type: Type }>
): Readonly<{ ast: PostgresAstNode; type: Type }> | null {
  const from = postgresCastTypeName(input.type);
  const to = postgresCastTypeName(cast.type);
  if (from == null || to == null) return null;
  if (resolvePostgresScalarCast(from, to) == null) return null;
  if (cast.failureBehavior !== Expression_Cast_FailureBehavior.THROW_EXCEPTION) return null;
  const type = cast.type!;
  const value = type.kind.value as { nullability: Type_Nullability };
  if (value.nullability !== Type_Nullability.NULLABLE) return null;
  if (type.kind.case === 'decimal')
    return { ast: materializePostgresOutput(input.ast, type), type };
  return {
    ast: { TypeCast: { arg: input.ast, typeName: { names: [pgString(to)], typemod: -1 } } },
    type,
  };
}
