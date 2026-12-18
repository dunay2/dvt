/** Bind PostgreSQL's binary set tree to existing canonical set and lineage semantics. */
import {
  RelSchema,
  type SetRel_SetOp,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';
import { SubstraitAnalysisError } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { canonicalPostgresSetOperation } from '../relationalSql/sets.js';

import {
  appendSourceRelation,
  nextSourceRelation,
  sourceError,
  sourceOutputFields,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { fetchSqlSource, orderSqlSource } from './ordering.js';

const setClauses = new Set([
  'op',
  'all',
  'larg',
  'rarg',
  'sortClause',
  'limitOffset',
  'limitCount',
  'limitOption',
]);

function readSetOperands(select: PostgresAstNode): readonly [PostgresAstNode, PostgresAstNode] {
  if (Object.keys(select).some((key) => !setClauses.has(key)))
    return sourceError(
      'unsupported_sql',
      'Set operations only admit an outer ORDER BY and Fetch.',
      select
    );
  return [{ SelectStmt: sqlObject(select['larg']) }, { SelectStmt: sqlObject(select['rarg']) }];
}

function appendSet(
  state: SqlCompilationState,
  op: SetRel_SetOp,
  left: SqlScope,
  right: SqlScope
): SqlScope {
  const operands = [left.entry, right.entry];
  if (left.entry.fields.length !== right.entry.fields.length) {
    return sourceError(
      'unsupported_sql',
      'Set operation operands must expose the same number of columns.'
    );
  }
  const binding = nextSourceRelation(state);
  const names = left.entry.fields.map(({ displayName }) => displayName!);
  const fields = sourceOutputFields(binding.relationId, names).map((field) => ({
    ...field,
    operandFieldIds: operands.map((input) => input.fields[field.outputOrdinal]!.fieldId),
  }));
  const entry = appendSourceRelation(state, {
    relation: create(RelSchema, {
      relType: {
        case: 'set',
        value: {
          common: { relAnchor: binding.relAnchor },
          op,
          inputs: operands.map(({ relation }) => relation),
        },
      },
    }),
    binding,
    inputs: operands.map((input) => input.binding.relationId),
    fields,
  });
  return {
    entry,
    bindings: names.map((name, ordinal) => ({ name, ordinal, qualifier: null })),
  };
}

function assertSetOrdering(clause: unknown): void {
  for (const item of sqlList(clause)) {
    const node = sqlObject(sqlObject(sqlObject(item)['SortBy'])['node']);
    if (node['ColumnRef'] != null) {
      const parts = sqlList(sqlObject(node['ColumnRef'])['fields']);
      if (parts.length === 1) continue;
    }
    if (node['A_Const'] == null)
      sourceError('unsupported_sql', 'Set ORDER BY requires an output name or position.', node);
  }
}

export function compileSourceSet(
  state: SqlCompilationState,
  select: PostgresAstNode,
  compileOperand: (node: PostgresAstNode, outputNames?: readonly string[]) => SqlScope
): SqlScope {
  const op = canonicalPostgresSetOperation(select['op'], select['all'] === true);
  if (op == null)
    return sourceError('unsupported_sql', 'Unrecognized PostgreSQL set operation.', select);
  const [left, right] = readSetOperands(select);
  const leftScope = compileOperand(left);
  // The first arm names set outputs. The right arm may have repeated anonymous targets.
  const rightScope = compileOperand(
    right,
    leftScope.bindings.map((field) => field.name)
  );
  let scope: SqlScope;
  try {
    scope = appendSet(state, op, leftScope, rightScope);
  } catch (error) {
    if (error instanceof SubstraitAnalysisError && error.code === 'invalid_structure')
      return sourceError(
        'unknown_type',
        'Set operation input types must align at each column.',
        select
      );
    throw error;
  }
  assertSetOrdering(select['sortClause']);
  const ordered = orderSqlSource(state, scope, scope.bindings, select['sortClause']);
  return fetchSqlSource(state, ordered, select['limitOffset'], select['limitCount']);
}
