/** Bind a bounded PostgreSQL numeric result only after validating the complete nested call. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';
import { postgresDecimalType } from '../postgresDecimal.js';
import {
  acceptsAverageInput,
  isRoundedAverageScale,
  roundedAverageProfile,
} from '../substrait-profile/roundedAverage.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import {
  assertOrdinarySqlCall,
  builtinSqlCallName,
  ensureSourceFunction,
} from './functionBindings.js';
import { resolveSourceOrdinal, sourceFieldExpression } from './references.js';
import { bindRoundedShare } from './roundedRatio.js';
import { readLiteral } from './scalarLiteral.js';
import { resolveWindow, type WindowScope, type WindowBinding } from './windowBindings.js';
import { movingWindowExpression } from './windowInvocation.js';

function averageOperand({ state, names }: WindowScope, call: PostgresAstNode): Expression {
  assertOrdinarySqlCall(call);
  const args = sqlList(call['args']);
  if (builtinSqlCallName(call) !== 'avg' || args.length !== 1)
    return sourceError('unsupported_sql', 'ROUND requires a moving AVG with one field.', call);
  const ordinal = resolveSourceOrdinal(state, names, sqlObject(args[0]));
  if (!acceptsAverageInput(names.schema[ordinal]!.type))
    return sourceError('unknown_type', 'A rounded moving AVG requires a bigint field.', call);
  return sourceFieldExpression(ordinal);
}

function bindAverage(
  scope: WindowScope,
  windows: ReadonlyMap<string, WindowBinding>,
  operand: PostgresAstNode,
  scale: number
): Expression {
  const { over, ...average } = sqlObject(operand['FuncCall']);
  if (!isRoundedAverageScale(scale) || over == null)
    return sourceError(
      'unsupported_sql',
      'A moving AVG requires a frame and a scale from 0 to 19.',
      operand
    );
  const field = averageOperand(scope, average);
  const window = resolveWindow(scope, sqlObject(over), windows);
  return movingWindowExpression(
    window,
    {
      functionReference: ensureSourceFunction(scope.state.plan, roundedAverageProfile.identity),
      arguments: [
        { argType: { case: 'value', value: field } },
        { argType: { case: 'type', value: postgresDecimalType(38, scale, false) } },
      ],
      outputType: postgresDecimalType(38, scale, true),
    },
    operand
  );
}

export function bindRoundedTarget(
  scope: WindowScope,
  call: PostgresAstNode,
  windows: ReadonlyMap<string, WindowBinding>
): Expression {
  assertOrdinarySqlCall(call);
  const args = sqlList(call['args']);
  if (args.length !== 2)
    return sourceError('unsupported_sql', 'ROUND requires the result scale.', call);
  const scale = readLiteral(sqlObject(args[1]));
  if (scale.case !== 'i32')
    return sourceError('unsupported_sql', 'ROUND requires a constant integer scale.', call);
  const operand = sqlObject(args[0]);
  return operand['A_Expr'] == null
    ? bindAverage(scope, windows, operand, scale.value)
    : bindRoundedShare(scope, windows, operand, scale.value);
}
