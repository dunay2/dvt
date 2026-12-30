/** PostgreSQL represents NULLIF as a comparison rather than an ordinary call. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';

import { comparisonScalar } from './comparisonOperands.js';
import { sqlList, sqlObject, sourceError } from './context.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { sqlIdentifier } from './references.js';

export function bindNullIf(
  context: PredicateContext,
  comparison: PostgresAstNode,
  resolveFirst: (node: PostgresAstNode) => Expression = (node) => operand(context, node)
): Expression {
  const operator = sqlList(comparison['name']).map(sqlIdentifier);
  if (comparison['kind'] !== 'AEXPR_NULLIF' || operator.length !== 1 || operator[0] !== '=') {
    return sourceError('unsupported_sql', 'Expected an explicit NULLIF comparison.', comparison);
  }
  const first = resolveFirst(sqlObject(comparison['lexpr']));
  const second = operand(context, sqlObject(comparison['rexpr']));
  return comparisonScalar(context, 'nullif', [first, second], comparison);
}
