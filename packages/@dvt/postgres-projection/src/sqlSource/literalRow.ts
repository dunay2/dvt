/** Own the bounded, explicitly aliased one-row SELECT with no physical source. */
import {
  ExpressionSchema,
  RelSchema,
  type Expression,
  type Expression_Literal,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  appendSourceRelation,
  nextSourceRelation,
  sourceBudget,
  sourceError,
  sourceOutputFields,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { readLiteral } from './scalarLiteral.js';

function literalType(literal: Expression_Literal['literalType']): Type {
  const attributes = { nullability: Type_Nullability.REQUIRED };
  switch (literal.case) {
    case 'i32':
    case 'string':
      return create(TypeSchema, { kind: { case: literal.case, value: attributes } });
    case 'boolean':
      return create(TypeSchema, { kind: { case: 'bool', value: attributes } });
    default:
      return sourceError('unsupported_sql', 'Unsupported source-free literal type.');
  }
}

function literalTarget(syntax: unknown): PostgresAstNode {
  const target = sqlObject(syntax);
  if (Object.keys(target).length !== 1)
    return sourceError(
      'unsupported_sql',
      'A literal output must contain exactly one target.',
      target
    );
  const item = sqlObject(target['ResTarget']);
  if (
    Object.keys(item).some((key) => !['name', 'val', 'indirection', 'location'].includes(key)) ||
    sqlList(item['indirection']).length > 0
  )
    return sourceError(
      'unsupported_sql',
      'Literal output indirection is outside the source profile.',
      item
    );
  return item;
}

function literalColumn(
  state: SqlCompilationState,
  syntax: unknown
): Readonly<{ name: string; type: Type; expression: Expression }> {
  sourceBudget(state);
  const item = literalTarget(syntax);
  if (typeof item['name'] !== 'string' || item['name'].length === 0)
    return sourceError(
      'unsupported_sql',
      'Literal outputs require explicit nonempty aliases.',
      item
    );
  const literal = readLiteral(sqlObject(item['val']));
  return {
    name: item['name'],
    type: literalType(literal),
    expression: create(ExpressionSchema, {
      rexType: { case: 'literal', value: { literalType: literal, nullable: false } },
    }),
  };
}

function admitLiteralStatement(select: PostgresAstNode, depth: number): void {
  if (depth !== 0)
    sourceError('unsupported_sql', 'A literal row must be the complete Model SELECT.', select);
  if (
    ['whereClause', 'havingClause', 'limitOffset', 'limitCount'].some((key) => select[key] != null)
  )
    sourceError('unsupported_sql', 'A literal row cannot filter or limit its one row.', select);
  if (
    ['distinctClause', 'groupClause', 'sortClause', 'windowClause'].some(
      (key) => sqlList(select[key]).length > 0
    ) ||
    ![undefined, 'LIMIT_OPTION_DEFAULT'].includes(select['limitOption'] as string | undefined)
  )
    return sourceError(
      'unsupported_sql',
      'A literal row must be the complete Model SELECT.',
      select
    );
}

export function compileLiteralRow(
  state: SqlCompilationState,
  select: PostgresAstNode,
  depth: number
): SqlScope {
  admitLiteralStatement(select, depth);
  const targets = sqlList(select['targetList']);
  if (targets.length === 0 || targets.length > 512)
    return sourceError(
      'ambiguous_reference',
      'Model outputs require between 1 and 512 unique names.'
    );
  const columns = targets.map((target) => literalColumn(state, target));
  const names = columns.map((column) => column.name);
  if (new Set(names).size !== names.length)
    return sourceError('ambiguous_reference', 'Literal output aliases must be unique.');
  const binding = nextSourceRelation(state);
  const entry = appendSourceRelation(state, {
    binding,
    inputs: [],
    fields: sourceOutputFields(binding.relationId, names),
    relation: create(RelSchema, {
      relType: {
        case: 'read',
        value: {
          common: { relAnchor: binding.relAnchor },
          baseSchema: {
            names,
            struct: {
              types: columns.map((column) => column.type),
              nullability: Type_Nullability.REQUIRED,
            },
          },
          readType: {
            case: 'virtualTable',
            value: { expressions: [{ fields: columns.map((column) => column.expression) }] },
          },
        },
      },
    }),
  });
  return { entry, bindings: names.map((name, ordinal) => ({ name, qualifier: null, ordinal })) };
}
