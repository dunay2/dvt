/** Decode PostgreSQL constants shared by predicates and source-free Model outputs. */
import type { Expression_Literal } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';

import { sourceError, sqlObject } from './context.js';

const scalarLiteralKinds = ['ival', 'fval', 'boolval', 'sval'] as const;
const scalarLiteralAttributes = new Set<string>([...scalarLiteralKinds, 'isnull', 'location']);

function integerLiteral(value: unknown): Expression_Literal['literalType'] {
  const integer = value === undefined ? 0 : value;
  if (
    typeof integer !== 'number' ||
    !Number.isInteger(integer) ||
    integer < -2147483648 ||
    integer > 2147483647
  )
    return sourceError('unsupported_sql', 'A literal integer must fit PostgreSQL int4.');
  return { case: 'i32', value: integer };
}

function scalarLiteral(kind: string, value: unknown): Expression_Literal['literalType'] {
  if (kind === 'ival') return integerLiteral(value);
  // PostgreSQL folds the sign after tokenizing 2147483648 as an FCONST.
  if (kind === 'fval' && value === '-2147483648') return integerLiteral(-2147483648);
  if (kind === 'boolval') {
    const flag = value === undefined ? false : value;
    if (typeof flag === 'boolean') return { case: 'boolean', value: flag };
  }
  if (kind === 'sval') {
    const text = value === undefined ? '' : value;
    if (typeof text === 'string') return { case: 'string', value: text };
  }
  return sourceError('unsupported_sql', 'Only int4, Boolean and text literals are admitted.');
}

export function readLiteral(node: PostgresAstNode): Expression_Literal['literalType'] {
  if (Object.keys(node).length !== 1 || node['A_Const'] == null)
    return sourceError('unsupported_sql', 'Expected a scalar literal.', node);
  const constant = sqlObject(node['A_Const']);
  const kinds = scalarLiteralKinds.filter((kind) => Object.hasOwn(constant, kind));
  if (
    kinds.length !== 1 ||
    (Object.hasOwn(constant, 'isnull') && constant['isnull'] !== false) ||
    Object.keys(constant).some((key) => !scalarLiteralAttributes.has(key))
  )
    return sourceError(
      'unsupported_sql',
      'A scalar literal must have exactly one admitted value.',
      node
    );
  const kind = kinds[0]!;
  const scalar = sqlObject(constant[kind]);
  if (Object.keys(scalar).some((key) => key !== kind))
    return sourceError('unsupported_sql', 'The literal value contains unsupported facts.', node);
  return scalarLiteral(kind, scalar[kind]);
}
