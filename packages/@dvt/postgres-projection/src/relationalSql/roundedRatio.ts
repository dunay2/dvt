/** Round the native quotient once, then check the declared PostgreSQL result precision. */
import type { Expression_ScalarFunction } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import { pgString, type PostgresAstNode } from '../postgresAst.js';
import { checkedPostgresDecimal38 } from '../postgresOutputType.js';
import { pgI32Literal } from '../postgresPredicateAst.js';
import { roundedShareScale } from '../substrait-profile/roundedRatio.js';

import { unsupported, type ExpressionScope } from './scope.js';

function binary(
  operator: '*' | '/',
  lexpr: PostgresAstNode,
  rexpr: PostgresAstNode
): PostgresAstNode {
  return { A_Expr: { kind: 'AEXPR_OP', name: [pgString(operator)], lexpr, rexpr } };
}

export function lowerRoundedShare(
  { plan, purpose }: Pick<ExpressionScope, 'plan' | 'purpose'>,
  fn: Expression_ScalarFunction,
  args: readonly PostgresAstNode[],
  types: readonly Type[]
): PostgresAstNode {
  const scale = roundedShareScale(plan, fn, types);
  if (scale === undefined) return unsupported('Rounded share differs from the admitted signature.');
  const ratio = binary('/', binary('*', args[0]!, args[1]!), args[2]!);
  const rounded = {
    FuncCall: { funcname: [pgString('round')], args: [ratio, pgI32Literal(scale)] },
  };
  return purpose === 'editable' ? rounded : checkedPostgresDecimal38(rounded, scale);
}
