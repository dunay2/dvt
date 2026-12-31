/** Compile only ROUND(decimal * subtotal / NULLIF(window SUM, 0), scale) in this SQL scope. */
import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';
import { decimalLiteralFromText, SubstraitAnalysisError } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { postgresDecimalType } from '../postgresDecimal.js';
import {
  acceptsSubtotal,
  isShareDivisor,
  roundedShareIdentity,
} from '../substrait-profile/roundedRatio.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { builtinSqlCallName, ensureSourceFunction } from './functionBindings.js';
import { bindNullIf } from './nullIfTarget.js';
import { predicateLiteral } from './predicateExpressions.js';
import { resolveSourceOrdinal, sourceFieldExpression, sqlIdentifier } from './references.js';
import { bindMovingAggregate } from './windowAggregates.js';
import { resolveWindow, type WindowScope, type WindowBinding } from './windowBindings.js';

type Windows = ReadonlyMap<string, WindowBinding>;

function binary(
  node: PostgresAstNode,
  operator: '*' | '/'
): readonly [PostgresAstNode, PostgresAstNode] {
  const operation = sqlObject(node['A_Expr']);
  const names = sqlList(operation['name']).map(sqlIdentifier);
  if (operation['kind'] !== 'AEXPR_OP' || names.length !== 1 || names[0] !== operator)
    return sourceError(
      'unsupported_sql',
      'The rounded ratio requires a decimal product divided by a guarded total.',
      node
    );
  return [sqlObject(operation['lexpr']), sqlObject(operation['rexpr'])];
}

function decimalFactor(node: PostgresAstNode): Expression {
  const literal = sqlObject(sqlObject(node['A_Const'])['fval'])['fval'];
  const invalid = (): never =>
    sourceError(
      'unknown_type',
      'A share requires an exact decimal factor of at most 38 digits.',
      node
    );
  if (typeof literal !== 'string' || !literal.includes('.')) return invalid();
  try {
    return predicateLiteral({ case: 'decimal', value: decimalLiteralFromText(literal) });
  } catch (error) {
    if (error instanceof SubstraitAnalysisError) return invalid();
    throw error;
  }
}

function subtotal({ state, names }: WindowScope, node: PostgresAstNode): Expression {
  const ordinal = resolveSourceOrdinal(state, names, node);
  if (!acceptsSubtotal(names.schema[ordinal]!.type))
    return sourceError('unknown_type', 'A share requires a numeric(38,0) subtotal.', node);
  return sourceFieldExpression(ordinal);
}

function bindTotal(scope: WindowScope, windows: Windows, node: PostgresAstNode): Expression {
  const call = sqlObject(node['FuncCall']);
  if (builtinSqlCallName(call) !== 'sum' || call['over'] == null)
    return sourceError('unsupported_sql', 'The denominator requires a SUM window.', node);
  const window = resolveWindow(scope, sqlObject(call['over']), windows);
  return bindMovingAggregate(scope, call, window, 'sum');
}

function divisor(scope: WindowScope, windows: Windows, node: PostgresAstNode): Expression {
  const guard = bindNullIf(
    { state: scope.state, scope: scope.names },
    sqlObject(node['A_Expr']),
    (first) => bindTotal(scope, windows, first)
  );
  if (!isShareDivisor(scope.state.plan, guard.rexType))
    return sourceError(
      'unsupported_sql',
      'Guard the decimal window total with NULLIF(total, 0).',
      node
    );
  return guard;
}

export function bindRoundedShare(
  scope: WindowScope,
  windows: Windows,
  node: PostgresAstNode,
  scale: number
): Expression {
  if (scale < 0 || scale > 38)
    return sourceError('unknown_type', 'A share requires a scale from 0 to 38.', node);
  const [product, denominator] = binary(node, '/');
  const [factor, numerator] = binary(product, '*');
  const values = [
    decimalFactor(factor),
    subtotal(scope, numerator),
    divisor(scope, windows, denominator),
  ];
  return create(ExpressionSchema, {
    rexType: {
      case: 'scalarFunction',
      value: {
        functionReference: ensureSourceFunction(scope.state.plan, roundedShareIdentity),
        arguments: [
          ...values.map((value) => ({ argType: { case: 'value' as const, value } })),
          { argType: { case: 'type', value: postgresDecimalType(38, scale, false) } },
        ],
        outputType: postgresDecimalType(38, scale, true),
      },
    },
  });
}
