/** Bind scalar expressions supported as Model SQL targets. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { isWholeDecimal38, postgresDecimalType } from '../postgresDecimal.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { sourceScalar } from './functionBindings.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { bindPrefixTarget } from './prefixTarget.js';
import { sqlIdentifier } from './references.js';

type CalculatedTarget = Readonly<{ name: string; expression: Expression }>;
const difference = {
  urn: 'extension:io.substrait:functions_arithmetic_decimal',
  name: 'subtract:dec_dec',
};

function bindDifference(
  context: PredicateContext,
  syntax: PostgresAstNode
): CalculatedTarget | null {
  if (syntax['kind'] !== 'AEXPR_OP') return null;
  const operators = sqlList(syntax['name']).map(sqlIdentifier);
  if (operators.join('.') !== '-') return null;
  const args = ['lexpr', 'rexpr'].map((key) => operand(context, sqlObject(syntax[key])));
  const types = args.map((arg) => deriveExpressionSchema(arg, context.scope.schema).type);
  if (!types.every(isWholeDecimal38))
    return sourceError(
      'unknown_type',
      'Subtraction requires two scale-zero decimal(38) operands.',
      syntax
    );
  const type = postgresDecimalType(38, 0, true);
  return { name: '?column?', expression: sourceScalar(context.state.plan, difference, args, type) };
}

export function bindCalculatedTarget(
  context: PredicateContext,
  node: PostgresAstNode
): CalculatedTarget | null {
  if (node['FuncCall'] != null) return bindPrefixTarget(context, sqlObject(node['FuncCall']));
  if (node['A_Expr'] != null) return bindDifference(context, sqlObject(node['A_Expr']));
  return null;
}
