/** Preserve the first type of NULLIF and promote COALESCE to a lossless common type. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import {
  buildPostgresScalarCast,
  postgresCastTypeName,
  resolvePostgresScalarCast,
} from '../postgresScalarCast.js';
import { haveSamePostgresComparisonType } from '../relationalSql/scalarArguments.js';
import { scalarBindings, scalarResultType } from '../relationalSql/scalarBindings.js';

import { sourceError } from './context.js';
import { sourceScalar } from './functionBindings.js';
import type { PredicateContext } from './predicateOperands.js';
type TypedOperand = Readonly<{ expression: Expression; type: Type }>;

const integerSources = new Set<Type['kind']['case']>(['i32', 'i64']);
const numericTargets = new Set<Type['kind']['case']>(['i64', 'decimal']);

function exactIntegerCast(source: Type, target: Type): Type | undefined {
  if (!integerSources.has(source.kind.case)) return;
  if (!numericTargets.has(target.kind.case)) return;
  const from = postgresCastTypeName(source);
  const to = postgresCastTypeName(target);
  if (!from || !to) return;
  const cast = resolvePostgresScalarCast(from, to);
  return cast?.mayRejectValue === false ? cast.type : undefined;
}

function align(input: TypedOperand, target: Type, node: PostgresAstNode): TypedOperand {
  if (haveSamePostgresComparisonType(input.type, target)) return input;
  const type = exactIntegerCast(input.type, target);
  if (!type)
    return sourceError('unknown_type', 'Comparison requires a lossless common type.', node);
  return { type, expression: buildPostgresScalarCast(input.expression, type) };
}

function commonTarget(args: readonly TypedOperand[]): Type {
  return (
    args.find((arg) => arg.type.kind.case === 'decimal') ??
    args.find((arg) => arg.type.kind.case === 'i64') ??
    args[0]!
  ).type;
}
export function comparisonScalar(
  context: PredicateContext,
  name: 'coalesce' | 'nullif',
  expressions: readonly Expression[],
  node: PostgresAstNode
): Expression {
  const inputs = expressions.map((expression) => ({
    expression,
    type: deriveExpressionSchema(expression, context.scope.schema).type,
  }));
  const binding = scalarBindings[name]!;
  const target = name === 'nullif' ? inputs[0]!.type : commonTarget(inputs);
  const aligned = inputs.map((input) => align(input, target, node));
  const types = aligned.map((arg) => arg.type);
  if (!binding.accepts(types))
    return sourceError('unknown_type', 'Comparison operands have incompatible types.', node);
  return sourceScalar(
    context.state.plan,
    { urn: 'extension:io.substrait:' + binding.family, name: binding.signature },
    aligned.map((arg) => arg.expression),
    scalarResultType(binding, types)
  );
}
