/** Render admitted Substrait window calls with their typed operands and window order. */
import type { Expression_WindowFunction } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';

import { pgString, type PostgresAstNode } from '../postgresAst.js';
import { lagResultType } from '../postgresWindowTypes.js';
import { inspectFunctionProfile } from '../substrait-profile/functions.js';
import { lagProfile } from '../substrait-profile/lag.js';
import { rankingWindowProfiles, rowNumberProfile } from '../substrait-profile/rowNumber.js';

import { sortAst, sortDirection } from './ordering.js';
import { unsupported, type ExpressionScope } from './scope.js';

type WindowOperand = Readonly<{ ast: PostgresAstNode; type: Type }>;

function assertLagOutput(fn: Expression_WindowFunction, operand: Type): void {
  const expected = lagResultType(operand) ?? unsupported('LAG requires a typed operand.');
  const output = fn.outputType ?? unsupported('LAG requires a declared result type.');
  if (!equals(TypeSchema, output, expected))
    unsupported('LAG operand and declared result types differ.');
}

export function lowerWindow(
  fn: Expression_WindowFunction,
  scope: ExpressionScope,
  inputs: readonly WindowOperand[]
): WindowOperand {
  const profile = inspectFunctionProfile(scope.plan, fn);
  if (!profile.ok) return unsupported('Window invocation is outside the admitted profile.');
  if (profile.value === lagProfile) assertLagOutput(fn, inputs[0]!.type);
  else if (profile.value !== rowNumberProfile && !rankingWindowProfiles.includes(profile.value))
    return unsupported('Window invocation is outside the admitted profile.');
  const firstPartition = fn.arguments.length;
  const firstSort = firstPartition + fn.partitions.length;
  const args = inputs.slice(0, firstPartition).map(({ ast }) => ast);
  const partitions = inputs.slice(firstPartition, firstSort).map(({ ast }) => ast);
  const sorts = fn.sorts.map((sort, index) =>
    sortAst(inputs[firstSort + index]!.ast, sortDirection(sort))
  );
  return {
    type: fn.outputType!,
    ast: {
      FuncCall: {
        funcname: [pgString(profile.value.identity.name)],
        ...(args.length === 0 ? {} : { args }),
        over: {
          ...(partitions.length === 0 ? {} : { partitionClause: partitions }),
          ...(sorts.length === 0 ? {} : { orderClause: sorts }),
        },
      },
    },
  };
}
