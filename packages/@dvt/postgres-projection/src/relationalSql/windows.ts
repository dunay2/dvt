/** Render admitted Substrait window calls with their typed operands and window order. */
import type { Expression_WindowFunction } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';

import { pgString, type PostgresAstNode } from '../postgresAst.js';
import { isDecimalSumOperand } from '../postgresDecimal.js';
import { pgFixedRowsFrame } from '../postgresWindowFrame.js';
import { lagResultType } from '../postgresWindowTypes.js';
import { inspectFunctionProfile } from '../substrait-profile/functions.js';
import type { FunctionProfile } from '../substrait-profile/invocation.js';
import { lagProfile } from '../substrait-profile/lag.js';
import {
  movingCountProfile,
  movingDecimalSumProfile,
} from '../substrait-profile/movingAggregates.js';
import { rankingWindowProfiles, rowNumberProfile } from '../substrait-profile/rowNumber.js';
import { readFixedRowsFrame } from '../substrait-profile/windowFrame.js';

import { sortAst, sortDirection } from './ordering.js';
import { unsupported, type ExpressionScope } from './scope.js';

type WindowOperand = Readonly<{ ast: PostgresAstNode; type: Type }>;
const analyticProfiles: ReadonlySet<FunctionProfile> = new Set([
  rowNumberProfile,
  ...rankingWindowProfiles,
  lagProfile,
]);

function assertLagOutput(fn: Expression_WindowFunction, operand: Type): void {
  const expected = lagResultType(operand) ?? unsupported('LAG requires a typed operand.');
  const output = fn.outputType ?? unsupported('LAG requires a declared result type.');
  if (!equals(TypeSchema, output, expected))
    unsupported('LAG operand and declared result types differ.');
}

function windowCallAst(profile: FunctionProfile, args: readonly WindowOperand[]): PostgresAstNode {
  if (profile === movingCountProfile) return { funcname: [pgString('count')], agg_star: true };
  if (profile === movingDecimalSumProfile) {
    if (!isDecimalSumOperand(args[0]!.type))
      return unsupported('Decimal SUM operand is outside the admitted range.');
    return { funcname: [pgString('sum')], args: [args[0]!.ast] };
  }
  if (!analyticProfiles.has(profile))
    return unsupported('Window invocation is outside the admitted profile.');
  return {
    funcname: [pgString(profile.identity.name)],
    ...(args.length === 0 ? {} : { args: args.map(({ ast }) => ast) }),
  };
}

export function lowerWindow(
  fn: Expression_WindowFunction,
  scope: ExpressionScope,
  inputs: readonly WindowOperand[]
): WindowOperand {
  const profile = inspectFunctionProfile(scope.plan, fn);
  if (!profile.ok) return unsupported('Window invocation is outside the admitted profile.');
  if (profile.value === lagProfile) assertLagOutput(fn, inputs[0]!.type);
  const firstPartition = fn.arguments.length;
  const firstSort = firstPartition + fn.partitions.length;
  const call = windowCallAst(profile.value, inputs.slice(0, firstPartition));
  const partitions = inputs.slice(firstPartition, firstSort).map(({ ast }) => ast);
  const sorts = fn.sorts.map((sort, index) =>
    sortAst(inputs[firstSort + index]!.ast, sortDirection(sort))
  );
  const offset = readFixedRowsFrame(fn);
  return {
    type: fn.outputType!,
    ast: {
      FuncCall: {
        ...call,
        over: {
          ...(partitions.length === 0 ? {} : { partitionClause: partitions }),
          ...(sorts.length === 0 ? {} : { orderClause: sorts }),
          ...(offset === undefined ? {} : pgFixedRowsFrame(offset)),
        },
      },
    },
  };
}
