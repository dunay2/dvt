/** Encode and inspect a single scalar comparison against a typed threshold. */
import { decimalThreshold, integerThreshold } from './canvasUnaryLiteral';
import { filterValue } from './canvasFilterOperand';
import { create } from '@bufbuild/protobuf';
import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  type Type,
  TypeSchema,
  Type_BooleanSchema,
  Type_Nullability,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { SubstraitAnalysisError } from '@dvt/substrait-analysis';
import { buildDvtSubstraitStandardCapabilityId } from '@dvt/contracts';
import {
  DVT_SUBSTRAIT_JOIN_COMPARISON_OPERATORS,
  comparisonFunctionIdentity,
  type DvtSubstraitJoinComparisonOperator,
} from '@dvt/postgres-projection';

import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';

export type FilterComparisonOperator = DvtSubstraitJoinComparisonOperator;

type FilterComparisonInspection = Readonly<{
  operator: FilterComparisonOperator;
  capabilityId: string;
  sourceOrdinal: number;
  value: string;
  dataType: string;
  precision?: number;
  scale?: number;
}>;

function filterLiteral(type: Type, text: string): Expression {
  switch (type.kind.case) {
    case 'decimal': {
      const value = decimalThreshold(text, type.kind.value);
      return create(ExpressionSchema, {
        rexType: { case: 'literal', value: { literalType: { case: 'decimal', value } } },
      });
    }
    case 'string':
      return dvtSubstraitExpression.literal({ dataType: 'string', value: text });
    case 'i64':
      return dvtSubstraitExpression.literal({ dataType: 'i64', value: integerThreshold(text, 64) });
    case 'i32':
      return create(ExpressionSchema, {
        rexType: {
          case: 'literal',
          value: { literalType: { case: 'i32', value: Number(integerThreshold(text, 32)) } },
        },
      });
    default:
      throw new SubstraitAnalysisError('invalid_binding', 'Unsupported filter type.');
  }
}

function capabilityId(operator: FilterComparisonOperator): string {
  const identity = comparisonFunctionIdentity(operator);
  return buildDvtSubstraitStandardCapabilityId('scalar-function', {
    sourceKind: 'simple-extension',
    urn: identity.urn,
    name: identity.name,
  });
}

export const canvasFilterComparison = {
  capabilities: DVT_SUBSTRAIT_JOIN_COMPARISON_OPERATORS.map((operator) => ({
    operator,
    capabilityId: capabilityId(operator),
  })),

  create(
    plan: Plan,
    operator: FilterComparisonOperator,
    sourceOrdinal: number,
    value: Readonly<{ type: Type; text: string }>
  ): Expression {
    const { functionAnchor } = dvtSubstraitExpression.ensureScalarFunction(
      plan,
      comparisonFunctionIdentity(operator)
    );
    return dvtSubstraitExpression.scalarFunction({
      functionReference: functionAnchor,
      arguments: [
        dvtSubstraitExpression.field(sourceOrdinal),
        filterLiteral(value.type, value.text),
      ],
      outputType: create(TypeSchema, {
        kind: {
          case: 'bool',
          value: create(Type_BooleanSchema, { nullability: Type_Nullability.NULLABLE }),
        },
      }),
    });
  },

  inspect(plan: Plan, expression: Expression | undefined): FilterComparisonInspection | null {
    for (const operator of DVT_SUBSTRAIT_JOIN_COMPARISON_OPERATORS) {
      const scalar = dvtSubstraitExpression.inspectScalarFunction(
        plan,
        expression,
        comparisonFunctionIdentity(operator)
      );
      const result = inspectComparison(scalar, operator);
      if (result) return result;
    }
    return null;
  },
};

function inspectComparison(
  scalar: ReturnType<typeof dvtSubstraitExpression.inspectScalarFunction>,
  operator: FilterComparisonOperator
): FilterComparisonInspection | null {
  if (scalar == null || scalar.arguments.length !== 2) return null;
  if (scalar.outputType?.kind.case !== 'bool') return null;
  const sourceOrdinal = dvtSubstraitExpression.fieldOrdinal(scalar.arguments[0]);
  const value = filterValue(scalar.arguments[1]);
  if (sourceOrdinal == null || value == null) return null;
  return {
    operator,
    capabilityId: capabilityId(operator),
    sourceOrdinal,
    ...value,
  };
}
