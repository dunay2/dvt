/** Match PostgreSQL COALESCE to a common, lossless invocation of the existing comparison scalar. */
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
import { admitsCompleteArgumentCount } from '../substrait-profile/arity.js';
import { bindingRange } from '../substrait-profile/columnBinding.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { sourceScalar } from './functionBindings.js';
import { operand, type PredicateContext } from './predicateOperands.js';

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
  if (cast?.mayRejectValue === false) return cast.type;
}

function align(input: TypedOperand, target: Type, node: PostgresAstNode): TypedOperand {
  if (haveSamePostgresComparisonType(input.type, target)) return input;
  const type = exactIntegerCast(input.type, target);
  if (!type) return sourceError('unknown_type', 'COALESCE requires a lossless common type.', node);
  return { type, expression: buildPostgresScalarCast(input.expression, type) };
}

function commonTarget(args: readonly TypedOperand[]): Type {
  return (
    args.find((arg) => arg.type.kind.case === 'decimal') ??
    args.find((arg) => arg.type.kind.case === 'i64') ??
    args[0]!
  ).type;
}

export function bindCoalesce(context: PredicateContext, node: PostgresAstNode): Expression {
  const args = sqlList(node['args']);
  const binding = scalarBindings['coalesce']!;
  if (!admitsCompleteArgumentCount(bindingRange(binding), args.length))
    return sourceError('unsupported_sql', 'COALESCE requires at least two operands.', node);
  const inputs = args.map((arg) => {
    const expression = operand(context, sqlObject(arg));
    return { expression, type: deriveExpressionSchema(expression, context.scope.schema).type };
  });
  const target = commonTarget(inputs);
  const aligned = inputs.map((input) => align(input, target, node));
  const types = aligned.map((arg) => arg.type);
  if (!binding.accepts(types))
    return sourceError('unknown_type', 'COALESCE inputs have incompatible types.', node);
  return sourceScalar(
    context.state.plan,
    { urn: 'extension:io.substrait:' + binding.family, name: binding.signature },
    aligned.map((arg) => arg.expression),
    scalarResultType(binding, types)
  );
}
