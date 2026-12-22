/** Keep PostgreSQL SUM(decimal) precise at the point where its result becomes observable. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';
import { decimalSumScale, exactDecimal } from '../postgresDecimal.js';
import { checkedPostgresDecimal38 } from '../postgresOutputType.js';
import { dvtSubstraitExpressionReader } from '../substraitExpressionReader.js';

import type { expressionSql } from './expressions.js';
import { unsupported, type ExpressionScope } from './scope.js';

function isBigintWidening(value: ReturnType<typeof expressionSql>): boolean {
  const target = exactDecimal(value.type);
  return target?.precision === 19 && target.scale === 0;
}

/** Only an admitted bigint → decimal(19,0) can use PostgreSQL's native numeric SUM. */
export function decimalSumOperand(
  input: Expression,
  value: ReturnType<typeof expressionSql>,
  scope: ExpressionScope
): PostgresAstNode {
  const { rexType } = input;
  if (!scope.grouped || rexType.case !== 'cast') return value.ast;
  if (!isBigintWidening(value)) return value.ast;
  const ordinal = dvtSubstraitExpressionReader.fieldOrdinal(rexType.value.input);
  if (ordinal == null || scope.fields[ordinal]?.type.kind.case !== 'i64') return value.ast;
  return scope.columns[ordinal]!;
}

export function decimalSumResult(
  sum: PostgresAstNode,
  input: Type,
  output: Type,
  scope: ExpressionScope
): PostgresAstNode {
  const scale = decimalSumScale(input);
  if (scale === undefined || scale !== decimalSumScale(output))
    return unsupported('Decimal SUM requires the input scale on its result.');
  // A grouped CTAS applies its declared numeric(38,s) once at the final target.
  if (scope.purpose === 'editable' || scope.grouped?.materializing) return sum;
  return checkedPostgresDecimal38(sum, scale);
}
