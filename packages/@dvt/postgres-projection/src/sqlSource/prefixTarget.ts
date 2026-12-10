/** Normalize the admitted PostgreSQL text prefix to Substrait left. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { sourceFieldType } from '../postgresInputType.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { assertOrdinarySqlCall, builtinSqlCallName, sourceScalar } from './functionBindings.js';
import { predicateLiteral } from './predicateExpressions.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { readLiteral } from './scalarLiteral.js';

const prefix = { urn: 'extension:io.substrait:functions_string', name: 'left:str_i32' };

function readPrefixLength(node: unknown, call: PostgresAstNode): Expression {
  const length = readLiteral(sqlObject(node));
  if (length.case !== 'i32' || length.value < 0)
    return sourceError(
      'unsupported_sql',
      'A text prefix requires a nonnegative integer length.',
      call
    );
  return predicateLiteral(length);
}

function assertFirstCharacter(node: unknown, call: PostgresAstNode): void {
  const start = readLiteral(sqlObject(node));
  if (start.case !== 'i32' || start.value !== 1)
    sourceError('unsupported_sql', 'A text prefix must start at position one.', call);
}

function prefixArguments(
  context: PredicateContext,
  name: 'left' | 'substr',
  call: PostgresAstNode
): readonly Expression[] {
  const args = sqlList(call['args']);
  const count = name === 'substr' ? 3 : 2;
  if (args.length !== count)
    return sourceError('unsupported_sql', 'A text prefix requires its explicit length.', call);
  if (name === 'substr') assertFirstCharacter(args[1], call);
  const text = operand(context, sqlObject(args[0]));
  const type = deriveExpressionSchema(text, context.scope.schema).type;
  if (type.kind.case !== 'string')
    return sourceError('unknown_type', 'A text prefix requires a text operand.', call);
  return [text, readPrefixLength(args.at(-1), call)];
}

export function bindPrefixTarget(
  context: PredicateContext,
  call: PostgresAstNode
): Readonly<{ name: string; expression: Expression }> | null {
  const name = builtinSqlCallName(call);
  if (name !== 'left' && name !== 'substr') return null;
  assertOrdinarySqlCall(call);
  const args = prefixArguments(context, name, call);
  const type = sourceFieldType('string', true);
  return { name, expression: sourceScalar(context.state.plan, prefix, args, type) };
}
