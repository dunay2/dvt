/** Preserve SQL output-name precedence, hidden sort fields and exact Fetch bounds. */
import {
  ExpressionSchema,
  RelSchema,
  SortField_SortDirection,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  appendSourceRelation,
  nextSourceRelation,
  sourceError,
  sourceNameScope,
  sourceOutputFields,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
  type SqlNameScope,
} from './context.js';
import { resolveSourceOrdinal, sourceFieldExpression, sqlColumnParts } from './references.js';
import type { SqlTargetSelection } from './selection.js';

function integerText(node: PostgresAstNode): unknown {
  if (node['ival'] == null) {
    return node['fval'] == null ? undefined : sqlObject(node['fval'])['fval'];
  }
  // An Integer message without a scalar property is the protobuf encoding of zero.
  const integer = sqlObject(node['ival'])['ival'] ?? 0;
  return Number.isSafeInteger(integer) ? String(integer) : undefined;
}

function exactFetchBound(value: unknown): bigint | null {
  if (value == null) return null;
  const node = sqlObject(sqlObject(value)['A_Const']);
  if (node['isnull'] === true) return null;
  const text = integerText(node);
  if (typeof text !== 'string' || !/^\d+$/u.test(text))
    return sourceError(
      'unsupported_sql',
      'Fetch bounds require nonnegative integer constants.',
      node
    );
  const bound = BigInt(text);
  if (bound > 9_223_372_036_854_775_807n)
    return sourceError('unsupported_sql', 'Fetch bound exceeds signed i64.', node);
  return bound;
}
const ascending = {
  SORTBY_NULLS_DEFAULT: SortField_SortDirection.ASC_NULLS_LAST,
  SORTBY_NULLS_FIRST: SortField_SortDirection.ASC_NULLS_FIRST,
  SORTBY_NULLS_LAST: SortField_SortDirection.ASC_NULLS_LAST,
};
const descending = {
  SORTBY_NULLS_DEFAULT: SortField_SortDirection.DESC_NULLS_FIRST,
  SORTBY_NULLS_FIRST: SortField_SortDirection.DESC_NULLS_FIRST,
  SORTBY_NULLS_LAST: SortField_SortDirection.DESC_NULLS_LAST,
};
const directions: ReadonlyMap<string, ReadonlyMap<string, SortField_SortDirection>> = new Map([
  ['SORTBY_DEFAULT', new Map(Object.entries(ascending))],
  ['SORTBY_ASC', new Map(Object.entries(ascending))],
  ['SORTBY_DESC', new Map(Object.entries(descending))],
]);

function sortDirection(sort: PostgresAstNode): SortField_SortDirection {
  const order = String(sort['sortby_dir'] ?? 'SORTBY_DEFAULT');
  const nulls = String(sort['sortby_nulls'] ?? 'SORTBY_NULLS_DEFAULT');
  const direction = directions.get(order)?.get(nulls);
  if (direction === undefined || sqlList(sort['useOp']).length > 0) {
    return sourceError('unsupported_sql', 'Custom sorting is outside the source profile.', sort);
  }
  return direction;
}

function sortOrdinal(
  state: SqlCompilationState,
  names: SqlNameScope,
  selected: readonly SqlTargetSelection[],
  node: PostgresAstNode
): number {
  if (node['A_Const'] == null) {
    const parts = sqlColumnParts(node);
    const output =
      parts.length === 1 ? selected.find((field) => field.name === parts[0]) : undefined;
    return output?.ordinal ?? resolveSourceOrdinal(state, names, node);
  }
  const position = exactFetchBound(node) ?? 0n;
  const target = selected[Number(position - 1n)];
  if (target == null) {
    return sourceError(
      'unknown_column',
      'ORDER BY position is outside the output.',
      sqlObject(node['A_Const'])
    );
  }
  return target.ordinal;
}
export function orderSqlSource(
  state: SqlCompilationState,
  scope: SqlScope,
  selected: readonly SqlTargetSelection[],
  clause: unknown
): SqlScope {
  const syntax = sqlList(clause);
  if (syntax.length === 0) return scope;
  const names = sourceNameScope(state, scope);
  const sorts = syntax.map((item) => {
    const sort = sqlObject(sqlObject(item)['SortBy']);
    const direction = sortDirection(sort);
    const ordinal = sortOrdinal(state, names, selected, sqlObject(sort['node']));
    return {
      expr: sourceFieldExpression(ordinal),
      sortKind: { case: 'direction' as const, value: direction },
    };
  });
  const binding = nextSourceRelation(state);
  return {
    bindings: scope.bindings,
    entry: appendSourceRelation(state, {
      relation: create(RelSchema, {
        relType: {
          case: 'sort',
          value: { common: { relAnchor: binding.relAnchor }, input: scope.entry.relation, sorts },
        },
      }),
      binding,
      inputs: [scope.entry.binding.relationId],
      fields: sourceOutputFields(
        binding.relationId,
        scope.entry.fields.map((field) => field.displayName!),
        scope.entry.fields.map((field) => field.fieldId)
      ),
    }),
  };
}
export function fetchSqlSource(
  state: SqlCompilationState,
  scope: SqlScope,
  offsetValue: unknown,
  countValue: unknown
): SqlScope {
  const offset = exactFetchBound(offsetValue);
  const count = exactFetchBound(countValue);
  if (offset == null && count == null) return scope;
  const literal = (value: bigint): Expression =>
    create(ExpressionSchema, {
      rexType: { case: 'literal', value: { literalType: { case: 'i64', value } } },
    });
  const binding = nextSourceRelation(state);
  return {
    bindings: scope.bindings,
    entry: appendSourceRelation(state, {
      relation: create(RelSchema, {
        relType: {
          case: 'fetch',
          value: {
            common: { relAnchor: binding.relAnchor },
            input: scope.entry.relation,
            ...(offset == null ? {} : { offsetExpr: literal(offset) }),
            ...(count == null ? {} : { countExpr: literal(count) }),
          },
        },
      }),
      binding,
      inputs: [scope.entry.binding.relationId],
      fields: sourceOutputFields(
        binding.relationId,
        scope.entry.fields.map((field) => field.displayName!),
        scope.entry.fields.map((field) => field.fieldId)
      ),
    }),
  };
}
