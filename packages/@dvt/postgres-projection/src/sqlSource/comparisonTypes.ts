import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { sourceFieldType } from '../postgresInputType.js';
import {
  buildPostgresScalarCast,
  postgresCastTypeName,
  resolvePostgresScalarCast,
} from '../postgresScalarCast.js';
import { comparable } from '../relationalSql/scalarArguments.js';

import { sourceError } from './context.js';
import type { PredicateContext } from './predicateOperands.js';

function widenDecimalComparison(
  operands: readonly Expression[],
  native: readonly (string | undefined)[]
): readonly Expression[] | null {
  const decimalIndex = native.findIndex((type) => type?.startsWith('numeric('));
  if (decimalIndex < 0) return null;
  const integerIndex = 1 - decimalIndex;
  const integer = native[integerIndex];
  if (integer !== 'integer' && integer !== 'bigint') return null;
  const cast = resolvePostgresScalarCast(integer, native[decimalIndex]!);
  if (cast == null) return null;
  return operands.map((operand, index) =>
    index === integerIndex ? buildPostgresScalarCast(operand, cast.type) : operand
  );
}

export function alignComparisonOperands(
  ctx: PredicateContext,
  operands: readonly Expression[],
  node: PostgresAstNode
): readonly Expression[] {
  const types = operands.map((operand) => deriveExpressionSchema(operand, ctx.scope.schema).type);
  if (comparable(types)) return operands;
  const native = types.map(postgresCastTypeName);
  const widened = widenDecimalComparison(operands, native);
  if (widened != null) return widened;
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
