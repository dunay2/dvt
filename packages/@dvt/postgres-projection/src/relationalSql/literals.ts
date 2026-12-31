/** Lower scalar literals for the PostgreSQL expression projection. */
import type {
  Expression,
  Expression_Literal_Decimal,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { decimalLiteralText } from '@dvt/substrait-analysis';

import {
  pgString,
  pgStringLiteral,
  pgTimestampTzLiteral,
  type PostgresAstNode,
} from '../postgresAst.js';
import { isoDateForEpochDay } from '../postgresDateLiteral.js';
import { postgresDecimalType } from '../postgresDecimal.js';
import { materializePostgresOutput, postgresOutputType } from '../postgresOutputType.js';
import {
  pgBooleanLiteral,
  pgI32Literal,
  pgI64Literal,
  pgFp64Literal,
} from '../postgresPredicateAst.js';
import { dvtSubstraitExpressionReader } from '../substraitExpressionReader.js';

import { unsupported } from './scope.js';

const nullNames = new Map([
  ['string', 'text'],
  ['i32', 'integer'],
  ['i64', 'bigint'],
  ['fp64', 'float8'],
  ['bool', 'boolean'],
]);
const literalRenderers = {
  string: pgStringLiteral,
  bool: pgBooleanLiteral,
  i64: pgI64Literal,
  fp64: pgFp64Literal,
  precisionTimestampTz: pgTimestampTzLiteral,
};

function isNullable(type: Type): boolean {
  const shape = type.kind.value;
  return shape != null && 'nullability' in shape && shape.nullability === Type_Nullability.NULLABLE;
}

function lowerNull(type: Type): PostgresAstNode {
  if (!isNullable(type) || postgresOutputType(type) == null)
    return unsupported('NULL requires a nullable PostgreSQL type with the standard variation.');
  const value = { A_Const: { isnull: true } };
  if (type.kind.case === 'decimal') return materializePostgresOutput(value, type);
  const name = nullNames.get(type.kind.case ?? '');
  if (name == null) return unsupported('NULL type is outside the admitted PostgreSQL profile.');
  return {
    TypeCast: {
      arg: value,
      typeName: { names: [pgString(name)], typemod: -1 },
    },
  };
}

function lowerDate(day: number): PostgresAstNode {
  const iso = isoDateForEpochDay(day);
  if (iso === undefined)
    return unsupported('Date literal is outside the Substrait calendar range.');
  return {
    TypeCast: { arg: pgStringLiteral(iso), typeName: { names: [pgString('date')], typemod: -1 } },
  };
}

function renderScalar(expression: Expression): PostgresAstNode {
  const value = dvtSubstraitExpressionReader.literalValue(expression);
  if (value == null) return unsupported('Literal is outside the admitted PostgreSQL profile.');
  const renderer = literalRenderers[value.dataType] as (
    argument: NonNullable<ReturnType<typeof dvtSubstraitExpressionReader.literalValue>>['value']
  ) => PostgresAstNode;
  return renderer(value.value);
}

function lowerDecimal(literal: Expression_Literal_Decimal): PostgresAstNode {
  const text = decimalLiteralText(literal);
  if (literal.scale === 0) {
    const type = postgresDecimalType(literal.precision, 0, false);
    return materializePostgresOutput(pgStringLiteral(text), type);
  }
  return { A_Const: { fval: { fval: text } } };
}
export function lowerLiteral(expression: Expression): PostgresAstNode {
  const rex = expression.rexType;
  if (rex.case !== 'literal') return unsupported('Expected a literal.');
  if (rex.value.typeVariationReference !== 0)
    return unsupported('Literal type variation is outside the admitted PostgreSQL profile.');
  const literal = rex.value.literalType;
  switch (literal.case) {
    case 'null':
      return lowerNull(literal.value);
    case 'i32':
      return pgI32Literal(literal.value);
    case 'decimal':
      return lowerDecimal(literal.value);
    case 'date':
      return lowerDate(literal.value);
    default:
      return renderScalar(expression);
  }
}
