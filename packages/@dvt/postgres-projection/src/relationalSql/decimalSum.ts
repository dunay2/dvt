/** Keep PostgreSQL SUM(decimal) precise at the point where its result becomes observable. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';
import { decimalSumScale, exactDecimal } from '../postgresDecimal.js';
import { checkedPostgresDecimal38 } from '../postgresOutputType.js';
import { dvtSubstraitExpressionReader } from '../substraitExpressionReader.js';

import type { expressionSql } from './expressions.js';
import { unsupported, type ExpressionScope } from './scope.js';

function bigintColumn(
  input: Expression | undefined,
  scope: ExpressionScope
): PostgresAstNode | undefined {
  const ordinal = dvtSubstraitExpressionReader.fieldOrdinal(input);
  if (ordinal == null || scope.fields[ordinal]?.type.kind.case !== 'i64') return undefined;
  return scope.columns[ordinal];
}

/** Only an admitted bigint → decimal(19,0) can use PostgreSQL's native numeric SUM. */
export function decimalSumOperand(
  input: Expression,
  value: ReturnType<typeof expressionSql>,
  scope: ExpressionScope
): PostgresAstNode {
  const { rexType } = input;
  if (!scope.grouped || rexType.case !== 'cast') return value.ast;
  const target = exactDecimal(value.type);
  if (target?.precision !== 19 || target.scale !== 0) return value.ast;
  return bigintColumn(rexType.value.input, scope) ?? value.ast;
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
