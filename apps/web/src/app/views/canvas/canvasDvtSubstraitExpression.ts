import {
  dvtSubstraitExpressionReader,
  type DvtSubstraitLiteralValue,
} from '@dvt/postgres-projection';
export type { DvtSubstraitLiteralValue } from '@dvt/postgres-projection';
/** Owned concern: create and inspect shared primitives from the admitted Substrait profile. */
import { create } from '@bufbuild/protobuf';
import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { ensureScalarFunction } from './canvasExpressionDeclaration';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

function literalKind(
  literal: Exclude<DvtSubstraitLiteralValue, { dataType: 'precisionTimestampTz' }>
) {
  switch (literal.dataType) {
    case 'bool':
      return { case: 'boolean', value: literal.value } as const;
    case 'string':
      return { case: 'string', value: literal.value } as const;
    case 'i64':
      return { case: 'i64', value: literal.value } as const;
    case 'fp64':
      return { case: 'fp64', value: literal.value } as const;
  }
}

export const dvtSubstraitExpression = {
  field(ordinal: number): Expression {
    if (!Number.isSafeInteger(ordinal) || ordinal < 0) {
      throw new Error('Substrait direct field ordinal must be a non-negative safe integer.');
    }
    const segment = { referenceType: { case: 'structField' as const, value: { field: ordinal } } };
    return create(ExpressionSchema, {
      rexType: {
        case: 'selection',
        value: {
          referenceType: { case: 'directReference', value: segment },
          rootType: { case: 'rootReference', value: {} },
        },
      },
    });
  },
  fieldOrdinal: dvtSubstraitExpressionReader.fieldOrdinal,

  literal(literal: DvtSubstraitLiteralValue): Expression {
    if (literal.dataType === 'fp64' && !Number.isFinite(literal.value)) {
      throw new Error('Substrait fp64 literal must be finite.');
    }
    if (literal.dataType === 'precisionTimestampTz') {
      const milliseconds = Date.parse(literal.value);
      if (!Number.isFinite(milliseconds)) {
        throw new Error('Substrait timestamp literal is invalid.');
      }
      return create(ExpressionSchema, {
        rexType: {
          case: 'literal',
          value: {
            literalType: {
              case: 'precisionTimestampTz',
              value: {
                precision: 3,
                value: BigInt(milliseconds),
              },
            },
          },
        },
      });
    }
    const literalType = literalKind(literal);
    return create(ExpressionSchema, {
      rexType: {
        case: 'literal',
        value: { literalType },
      },
    });
  },
  literalValue: dvtSubstraitExpressionReader.literalValue,
  nullType: dvtSubstraitExpressionReader.nullType,

  ensureScalarFunction,

  scalarFunction(args: {
    functionReference: number;
    arguments: readonly Expression[];
    leadingEnumArguments?: readonly string[];
    options?: readonly Readonly<{ name: string; preference: readonly string[] }>[];
    outputType: Type;
  }): Expression {
    return create(ExpressionSchema, {
      rexType: {
        case: 'scalarFunction',
        value: {
          functionReference: args.functionReference,
          arguments: [
            ...(args.leadingEnumArguments ?? []).map((value) => ({
              argType: { case: 'enum' as const, value },
            })),
            ...args.arguments.map((value) => ({ argType: { case: 'value' as const, value } })),
          ],
          options: (args.options ?? []).map((option) => ({
            ...option,
            preference: [...option.preference],
          })),
          outputType: args.outputType,
        },
      },
    });
  },
  inspectScalarFunction: dvtSubstraitExpressionReader.inspectScalarFunction,
};
