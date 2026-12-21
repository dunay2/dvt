/** Render admitted Substrait window calls with their typed operands and window order. */
import type { Expression_WindowFunction } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';

import { pgString, type PostgresAstNode } from '../postgresAst.js';
import { decimalSumScale } from '../postgresDecimal.js';
import { checkedPostgresDecimal38 } from '../postgresOutputType.js';
import { pgI32Literal } from '../postgresPredicateAst.js';
import { pgRowsFrame } from '../postgresWindowFrame.js';
import { lagResultType } from '../postgresWindowTypes.js';
import { inspectFunctionProfile } from '../substrait-profile/functions.js';
import type { FunctionProfile } from '../substrait-profile/invocation.js';
import { lagProfile } from '../substrait-profile/lag.js';
import {
  movingCountProfile,
  movingDecimalSumProfile,
} from '../substrait-profile/movingAggregates.js';
import { acceptsAverageInput, roundedAverageProfile } from '../substrait-profile/roundedAverage.js';
import { rankingWindowProfiles, rowNumberProfile } from '../substrait-profile/rowNumber.js';
import { readRowsFrame } from '../substrait-profile/windowFrame.js';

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
  if (profile === roundedAverageProfile) {
    if (!acceptsAverageInput(args[0]!.type))
      return unsupported('Expected bigint for a rounded window average.');
    return { funcname: [pgString('avg')], args: [args[0]!.ast] };
  }
  if (profile === movingCountProfile) return { funcname: [pgString('count')], agg_star: true };
  if (profile === movingDecimalSumProfile) {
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
  const firstPartition = fn.arguments.filter((a) => a.argType.case === 'value').length;
  const firstSort = firstPartition + fn.partitions.length;
  const args = inputs.slice(0, firstPartition);
  const call = windowCallAst(profile.value, args);
  const partitions = inputs.slice(firstPartition, firstSort).map(({ ast }) => ast);
  const sorts = fn.sorts.map((sort, index) =>
    sortAst(inputs[firstSort + index]!.ast, sortDirection(sort))
  );
  const start = readRowsFrame(fn);
  const ast = {
    FuncCall: {
      ...call,
      over: {
        ...(partitions.length === 0 ? {} : { partitionClause: partitions }),
        ...(sorts.length === 0 ? {} : { orderClause: sorts }),
        ...(start === undefined ? {} : pgRowsFrame(start)),
      },
    },
  };
  return {
    type: fn.outputType!,
    ast: guardWindowResult(ast, profile.value, args, scope.purpose, fn.outputType!),
  };
}

function guardWindowResult(
  ast: PostgresAstNode,
  profile: FunctionProfile,
  args: readonly WindowOperand[],
  purpose: ExpressionScope['purpose'],
  result: Type
): PostgresAstNode {
  if (profile === roundedAverageProfile) {
    const scale = decimalSumScale(result) ?? unsupported('Missing average precision.');
    const rounded = {
      FuncCall: { funcname: [pgString('round')], args: [ast, pgI32Literal(scale)] },
    };
    return purpose === 'editable' ? rounded : checkedPostgresDecimal38(rounded, scale);
  }
  if (profile !== movingDecimalSumProfile) return ast;
  const scale = decimalSumScale(args[0]!.type);
  if (scale === undefined || scale !== decimalSumScale(result))
    return unsupported('Decimal window SUM requires the input scale on its result.');
  return purpose === 'editable' ? ast : checkedPostgresDecimal38(ast, scale);
}
