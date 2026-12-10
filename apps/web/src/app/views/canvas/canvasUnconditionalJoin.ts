/** Recognize a proven always-true predicate from the canonical inner JoinRel. */
import {
  JoinRel_JoinType,
  type Expression,
  type Rel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';

import { comparisonFunctionIdentity } from './canvasDvtSubstraitJoinConditionInspection';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';

function literalValue(expression: Expression | undefined): bigint | boolean | undefined {
  if (expression?.rexType.case !== 'literal') return undefined;
  const { literalType, typeVariationReference } = expression.rexType.value;
  if (typeVariationReference !== 0) return undefined;
  switch (literalType.case) {
    case 'boolean':
    case 'i64':
      return literalType.value;
    default:
      return undefined;
  }
}

function isIdenticalLiteralComparison(expression: Expression, plan: Plan): boolean {
  const call = dvtSubstraitExpression.inspectScalarFunction(
    plan,
    expression,
    comparisonFunctionIdentity('equal')
  );
  if (call?.arguments.length !== 2 || call.outputType?.kind.case !== 'bool') return false;
  const [left, right] = call.arguments;
  const value = literalValue(left);
  return value !== undefined && value === literalValue(right);
}

export function isCanvasUnconditionalJoin(relation: Rel, plan: Plan): boolean {
  if (relation.relType.case !== 'join') return false;
  const { type, expression } = relation.relType.value;
  if (type !== JoinRel_JoinType.INNER || expression == null) return false;

  if (expression.rexType.case === 'literal') return literalValue(expression) === true;
  return isIdenticalLiteralComparison(expression, plan);
}
