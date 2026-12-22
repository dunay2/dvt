/** Owned concern: build and inspect admitted calculated ProjectRel expressions. */
import { create } from '@bufbuild/protobuf';
import {
  AggregateFunction_AggregationInvocation,
  AggregationPhase,
  ExpressionSchema,
  Expression_WindowFunctionSchema,
  SortFieldSchema,
  SortField_SortDirection,
  type Expression,
  type Expression_WindowFunction,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  buildDvtSubstraitStandardCapabilityId,
} from '@dvt/contracts';
import { postgresDefaultWindowBounds } from '@dvt/postgres-projection';

import { rankingFunction, type RankingName } from './canvasMeasureFunctions';
import { readWindowOrder } from './canvasWindowBinding';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';

export type DvtSubstraitCalculatedExpression =
  | Readonly<{ kind: 'string-literal'; value: string }>
  | Readonly<{ kind: 'timestamp-literal'; value: string }>
  | Readonly<{ kind: 'row-number'; orderSourceOrdinal: number }>;

const capabilityId = (category: 'expression-form' | 'type', selector: string) =>
  buildDvtSubstraitStandardCapabilityId(category, {
    sourceKind: 'core',
    message: category === 'type' ? 'substrait.Type' : 'substrait.Expression',
    selector,
  });

function requireCapabilities(entryIds: readonly string[]): void {
  const supported = new Set(
    DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.flatMap((entry) =>
      entry.kind === 'standard' && entry.profileStatus === 'supported-profile'
        ? [entry.entryId]
        : []
    )
  );
  if (!entryIds.every((entryId) => supported.has(entryId))) {
    throw new Error('Calculated expression capabilities are not admitted.');
  }
}

export function buildDvtSubstraitCalculatedExpression(
  plan: Plan,
  calculation: DvtSubstraitCalculatedExpression
): Expression {
  if (calculation.kind === 'row-number')
    return buildRankingWindow(plan, 'row_number', calculation.orderSourceOrdinal);
  requireCapabilities([
    capabilityId('expression-form', 'rex_type.literal'),
    capabilityId(
      'type',
      calculation.kind === 'string-literal' ? 'kind.string' : 'kind.precision_timestamp_tz'
    ),
  ]);
  if (calculation.kind === 'string-literal') {
    return dvtSubstraitExpression.literal({ dataType: 'string', value: calculation.value });
  }
  return dvtSubstraitExpression.literal({
    dataType: 'precisionTimestampTz',
    value: calculation.value,
  });
}

export function buildRankingWindow(
  plan: Plan,
  name: RankingName,
  orderSourceOrdinal: number
): Expression {
  requireCapabilities([capabilityId('expression-form', 'rex_type.window_function')]);
  const functionReference = rankingFunction.ensure(plan, name);
  return create(ExpressionSchema, {
    rexType: {
      case: 'windowFunction',
      value: create(Expression_WindowFunctionSchema, {
        functionReference,
        outputType: rankingFunction.resultType(),
        phase: AggregationPhase.INITIAL_TO_RESULT,
        invocation: AggregateFunction_AggregationInvocation.ALL,
        sorts: [
          create(SortFieldSchema, {
            expr: dvtSubstraitExpression.field(orderSourceOrdinal),
            sortKind: { case: 'direction', value: SortField_SortDirection.ASC_NULLS_LAST },
          }),
        ],
        ...postgresDefaultWindowBounds,
      }),
    },
  });
}

type CalculatedBinding = Readonly<{
  calculation: DvtSubstraitCalculatedExpression;
  functionAnchors: readonly number[];
}>;

function inspectLiteral(expression: Expression): CalculatedBinding | null {
  const literal = dvtSubstraitExpression.literalValue(expression);
  if (literal?.dataType === 'string') {
    return { calculation: { kind: 'string-literal', value: literal.value }, functionAnchors: [] };
  }
  if (literal?.dataType === 'precisionTimestampTz') {
    return {
      calculation: { kind: 'timestamp-literal', value: literal.value },
      functionAnchors: [],
    };
  }
  return null;
}

export function inspectDvtSubstraitCalculatedExpression(
  plan: Plan,
  expression: Expression
): CalculatedBinding | null {
  if (expression.rexType.case === 'literal') return inspectLiteral(expression);
  if (expression.rexType.case !== 'windowFunction') return null;
  return inspectRowNumber(plan, expression.rexType.value);
}

function inspectRowNumber(plan: Plan, window: Expression_WindowFunction): CalculatedBinding | null {
  if (window.partitions.length !== 0) return null;
  const order = readWindowOrder(window);
  if (order?.direction !== SortField_SortDirection.ASC_NULLS_LAST) return null;
  return rankingFunction.read(plan, window) !== 'row_number'
    ? null
    : {
        calculation: { kind: 'row-number', orderSourceOrdinal: order.ordinal },
        functionAnchors: [window.functionReference],
      };
}
