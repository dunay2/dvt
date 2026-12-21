/** Executable target bindings, independent of the surrounding relation shape. */
import type {
  Expression,
  Expression_ScalarFunction,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { clone, create } from '@bufbuild/protobuf';

import { pgString, pgStringLiteral, type PostgresAstNode } from '../postgresAst.js';
import { decimalArithmeticType, decimalSumScale } from '../postgresDecimal.js';
import { checkedPostgresDecimal38 } from '../postgresOutputType.js';
import { pgAnd, pgOr, pgComparison, pgNullTest } from '../postgresPredicateAst.js';

import {
  isNullTestable,
  comparable,
  sameType,
  utcYear,
  type ScalarArgumentGuard,
} from './scalarArguments.js';
import type { ExpressionScope } from './scope.js';

type Binding = Readonly<{
  family: string;
  signature: string;
  minimum: number;
  maximum?: number;
  accepts: ScalarArgumentGuard;
  output: 'string' | 'bool' | 'i32' | 'i64' | 'fp64' | 'operand';
  decimal?: 'subtract' | 'multiply';
  arguments?: (fn: Expression_ScalarFunction) => boolean;
  required?: boolean;
  sql: (
    args: readonly PostgresAstNode[],
    purpose: ExpressionScope['purpose'],
    types: readonly Type[]
  ) => PostgresAstNode;
}>;
const call = (name: string, args: readonly PostgresAstNode[]): PostgresAstNode => ({
  FuncCall: { funcname: [pgString(name)], args, funcformat: 'COERCE_EXPLICIT_CALL' },
});
const unary = (name: string, target = name): Binding => ({
  family: 'functions_string',
  signature: `${name}:str`,
  minimum: 1,
  maximum: 1,
  accepts: sameType('string'),
  output: 'string',
  sql: (args) => call(target, args),
});
const compare = (signature: string, operator: '=' | '<>' | '>' | '>=' | '<' | '<='): Binding => ({
  family: 'functions_comparison',
  signature,
  minimum: 2,
  maximum: 2,
  accepts: comparable,
  output: 'bool',
  sql: (args) => pgComparison(operator, args[0]!, args[1]!),
});
const boolean = (signature: string, sql: Binding['sql']): Binding => ({
  family: 'functions_boolean',
  signature,
  minimum: 2,
  maximum: 2,
  accepts: sameType('bool'),
  output: 'bool',
  sql,
});
const nullTest = (signature: string, negated: boolean): Binding => ({
  family: 'functions_comparison',
  signature,
  minimum: 1,
  maximum: 1,
  accepts: (types) => types.every(isNullTestable),
  output: 'bool',
  required: true,
  sql: (args) => pgNullTest(args[0]!, negated),
});

function admitsLeftLength(fn: Expression_ScalarFunction): boolean {
  const length = fn.arguments[1]?.argType;
  if (length?.case !== 'value') return false;
  return isNonnegativeInteger(length.value);
}

function isNonnegativeInteger({ rexType }: Expression): boolean {
  if (rexType.case !== 'literal') return false;
  const literal = rexType.value.literalType;
  return literal.case === 'i32' && literal.value >= 0;
}

function decimalBinding(name: 'subtract' | 'multiply'): Binding {
  return {
    family: 'functions_arithmetic_decimal',
    signature: name + ':dec_dec',
    minimum: 2,
    maximum: 2,
    accepts: (types) => decimalArithmeticType(name, types) != null,
    output: 'operand',
    decimal: name,
    sql: ([left, right], purpose, types) => {
      const operation = {
        A_Expr: {
          kind: 'AEXPR_OP',
          name: [pgString(name === 'subtract' ? '-' : '*')],
          lexpr: left,
          rexpr: right,
        },
      };
      const result = decimalArithmeticType(name, types)!;
      return purpose === 'editable'
        ? operation
        : checkedPostgresDecimal38(operation, decimalSumScale(result));
    },
  };
}

function numericBinding(name: string, type: 'i32' | 'i64' | 'fp64'): Binding {
  const operator = name === 'add' ? '+' : name === 'subtract' ? '-' : '*';
  return {
    family: 'functions_arithmetic',
    signature: name + ':' + type + '_' + type,
    minimum: 2,
    maximum: 2,
    accepts: sameType(type),
    output: type,
    sql: (args) => {
      const operands =
        type === 'i32'
          ? args
          : args.map((arg) => ({
              TypeCast: {
                arg,
                typeName: { names: [pgString(type === 'i64' ? 'bigint' : 'float8')], typemod: -1 },
              },
            }));
      return {
        A_Expr: {
          kind: 'AEXPR_OP',
          name: [pgString(operator)],
          lexpr: operands[0],
          rexpr: operands[1],
        },
      };
    },
  };
}

export const scalarBindings: Readonly<Record<string, Binding>> = {
  left: {
    family: 'functions_string',
    signature: 'left:str_i32',
    minimum: 2,
    maximum: 2,
    accepts: (types) => types[0]?.kind.case === 'string' && types[1]?.kind.case === 'i32',
    arguments: admitsLeftLength,
    output: 'string',
    sql: (args) => call('left', args),
  },
  'subtract:dec_dec': decimalBinding('subtract'),
  'multiply:dec_dec': decimalBinding('multiply'),
  ...Object.fromEntries(
    ['add', 'subtract', 'multiply'].flatMap((name) =>
      (['i32', 'i64', 'fp64'] as const).map((type) => [
        name + ':' + type + '_' + type,
        numericBinding(name, type),
      ])
    )
  ),
  'divide:i64_i64': {
    family: 'functions_arithmetic',
    signature: 'divide:i64_i64',
    minimum: 2,
    maximum: 2,
    accepts: sameType('i64'),
    output: 'i64',
    sql: (args) => ({
      A_Expr: {
        kind: 'AEXPR_OP',
        name: [pgString('/')],
        lexpr: {
          TypeCast: {
            arg: args[0],
            typeName: { names: [pgString('bigint')], typemod: -1 },
          },
        },
        rexpr: {
          TypeCast: {
            arg: args[1],
            typeName: { names: [pgString('bigint')], typemod: -1 },
          },
        },
      },
    }),
  },
  upper: unary('upper'),
  lower: unary('lower'),
  trim: unary('trim', 'btrim'),
  concat: {
    family: 'functions_string',
    signature: 'concat:str',
    minimum: 2,
    maximum: 2,
    accepts: sameType('string'),
    output: 'string',
    // Substrait ACCEPT_NULLS propagates null; PostgreSQL concat() does not.
    sql: (args) => ({
      A_Expr: { kind: 'AEXPR_OP', name: [pgString('||')], lexpr: args[0], rexpr: args[1] },
    }),
  },
  nullif: {
    family: 'functions_comparison',
    signature: 'nullif:any1_any1',
    minimum: 2,
    maximum: 2,
    accepts: comparable,
    arguments: (fn) =>
      fn.arguments.every(
        ({ argType }) => argType.case === 'value' && argType.value.rexType.case !== undefined
      ),
    output: 'operand',
    sql: (args) => ({
      A_Expr: { kind: 'AEXPR_NULLIF', name: [pgString('=')], lexpr: args[0], rexpr: args[1] },
    }),
  },
  coalesce: {
    family: 'functions_comparison',
    signature: 'coalesce:any1',
    minimum: 2,
    accepts: comparable,
    output: 'operand',
    sql: (args) => ({ CoalesceExpr: { args } }),
  },
  concat_ws: {
    family: 'functions_string',
    signature: 'concat_ws:str_str',
    minimum: 2,
    accepts: sameType('string'),
    output: 'string',
    // Pinned Substrait concat_ws.test: skip NULL values, but NULL separator returns NULL.
    sql: (args) => call('concat_ws', args),
  },
  extract: {
    family: 'functions_datetime',
    signature: 'extract:req_ptstz_str',
    minimum: 2,
    maximum: 2,
    accepts: (types) =>
      types[0]?.kind.case === 'precisionTimestampTz' && types[1]?.kind.case === 'string',
    arguments: utcYear,
    output: 'i64',
    sql: (args) => ({
      TypeCast: {
        arg: call('date_part', [pgStringLiteral('year'), call('timezone', [args[1]!, args[0]!])]),
        typeName: { names: [pgString('bigint')], typemod: -1 },
      },
    }),
  },
  equal: compare('equal', '='),
  not_equal: compare('not_equal', '<>'),
  gt: compare('gt', '>'),
  gte: compare('gte', '>='),
  lt: compare('lt', '<'),
  lte: compare('lte', '<='),
  and: boolean('and', pgAnd),
  or: boolean('or', pgOr),
  is_null: nullTest('is_null', false),
  is_not_null: nullTest('is_not_null', true),
};

/** Canonical result type shared by authoring admission and executable lowering. */
export function scalarResultType(binding: Binding, types: readonly Type[]): Type {
  if (binding.decimal) return decimalArithmeticType(binding.decimal, types)!;
  const nullability = binding.required ? Type_Nullability.REQUIRED : Type_Nullability.NULLABLE;
  const type =
    binding.output === 'operand'
      ? clone(TypeSchema, types[0]!)
      : create(TypeSchema, { kind: { case: binding.output, value: { nullability } } });
  if (type.kind.value != null && 'nullability' in type.kind.value)
    type.kind.value.nullability = nullability;
  return type;
}
