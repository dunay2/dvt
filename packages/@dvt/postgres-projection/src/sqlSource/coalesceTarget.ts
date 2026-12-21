/** Match PostgreSQL COALESCE to a common, lossless invocation of the existing comparison scalar. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';
import { scalarBindings } from '../relationalSql/scalarBindings.js';
import { admitsCompleteArgumentCount } from '../substrait-profile/arity.js';
import { bindingRange } from '../substrait-profile/columnBinding.js';

import { comparisonScalar } from './comparisonOperands.js';
import { sourceError, sqlList, sqlObject } from './context.js';
import { operand, type PredicateContext } from './predicateOperands.js';

export function bindCoalesce(context: PredicateContext, node: PostgresAstNode): Expression {
  const args = sqlList(node['args']);
  const binding = scalarBindings['coalesce']!;
  if (!admitsCompleteArgumentCount(bindingRange(binding), args.length))
    return sourceError('unsupported_sql', 'COALESCE requires at least two operands.', node);
  const inputs = args.map((arg) => operand(context, sqlObject(arg)));
  return comparisonScalar(context, 'coalesce', inputs, node);
}
