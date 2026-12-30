/** Bind checked SQL arithmetic without widening integer expressions before aggregation. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { decimalArithmeticType, postgresDecimalType } from '../postgresDecimal.js';
import { sourceFieldType } from '../postgresInputType.js';
import { buildPostgresScalarCast } from '../postgresScalarCast.js';

import { sourceBudget, sourceError, sqlList, sqlObject } from './context.js';
import { sourceScalar } from './functionBindings.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { sqlIdentifier } from './references.js';

const operatorNames = new Map([
  ['+', 'add'],
  ['-', 'subtract'],
  ['*', 'multiply'],
]);

function arithmeticSignature(
  name: string,
  types: readonly Type[],
  syntax: PostgresAstNode
): Readonly<{ name: string; urn: string; result: Type }> {
  if (types.every((type) => type.kind.case === 'i32'))
    return {
      urn: 'extension:io.substrait:functions_arithmetic',
      name: name + ':i32_i32',
      result: sourceFieldType('i32', true),
    };
  const result = decimalArithmeticType(name, types);
  if (result != null)
    return {
      urn: 'extension:io.substrait:functions_arithmetic_decimal',
      name: name + ':dec_dec',
      result,
    };
  return sourceError(
    'unknown_type',
    'Arithmetic requires an admitted pair of numeric operands.',
    syntax
  );
}

function decimalOperand(arg: Expression, type: Type): Expression {
  return type.kind.case === 'i32'
    ? buildPostgresScalarCast(arg, postgresDecimalType(10, 0, true))
    : arg;
}

export function bindArithmetic(
  context: PredicateContext,
  node: PostgresAstNode,
  depth = 0
): Expression {
  if (node['A_Expr'] == null) return operand(context, node, depth);
  sourceBudget(context.state);
  if (depth >= 64)
    return sourceError('unsupported_sql', 'Arithmetic nesting exceeds the source profile.', node);
  const syntax = sqlObject(node['A_Expr']);
  const name = operatorNames.get(sqlList(syntax['name']).map(sqlIdentifier).join('.'));
  if (!name || syntax['kind'] !== 'AEXPR_OP')
    return sourceError('unsupported_sql', 'Expected an admitted arithmetic operator.', syntax);
  const args = ['lexpr', 'rexpr'].map((key) =>
    bindArithmetic(context, sqlObject(syntax[key]), depth + 1)
  );
  const typeOf = (arg: Expression): Type => deriveExpressionSchema(arg, context.scope.schema).type;
  const types = args.map(typeOf);
  const aligned = types.some((t) => t.kind.case === 'decimal')
    ? args.map((arg, i) => decimalOperand(arg, types[i]!))
    : args;
  const signature = arithmeticSignature(name, aligned.map(typeOf), syntax);
  return sourceScalar(context.state.plan, signature, aligned, signature.result);
}
