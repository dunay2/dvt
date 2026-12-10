import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { sourceFieldType } from '../postgresInputType.js';
import { buildPostgresScalarCast, postgresCastTypeName } from '../postgresScalarCast.js';
import { comparable } from '../relationalSql/scalarArguments.js';

import { sourceError } from './context.js';
import type { PredicateContext } from './predicateOperands.js';

export function alignComparisonOperands(
  ctx: PredicateContext,
  operands: readonly Expression[],
  node: PostgresAstNode
): readonly Expression[] {
  const types = operands.map((operand) => deriveExpressionSchema(operand, ctx.scope.schema).type);
  if (comparable(types)) return operands;
  const native = types.map(postgresCastTypeName);
  if (native.includes('integer') && native.includes('bigint')) {
    const target = sourceFieldType('i64', true);
    return operands.map((operand, index) =>
      native[index] === 'integer' ? buildPostgresScalarCast(operand, target) : operand
    );
  }
  return sourceError(
    'unknown_type',
    'Comparison operands require the same admitted native type.',
    node
  );
}
