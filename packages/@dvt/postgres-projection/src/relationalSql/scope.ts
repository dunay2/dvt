/** SQL-local column bindings, not a second relational or expression model. */
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { SchemaField } from '@dvt/substrait-analysis';

import { DvtSubstraitPostgresProjectionError } from '../dvtProjection.js';
import {
  pgQualifiedColumnRef,
  pgRangeSubselect,
  pgRangeVar,
  type PostgresAstNode,
} from '../postgresAst.js';
import type { DvtPostgresOrderKey } from '../sortFetchPostgresProjection.js';

export type SqlInput = Readonly<{
  sharedName?: string;
  ast: PostgresAstNode;
  fields: readonly SchemaField[];
  orderBy: readonly DvtPostgresOrderKey[];
}>;
/** A FROM item already bound in the current SELECT scope. */
export type BoundRange = Readonly<{
  range: PostgresAstNode;
  columns: readonly PostgresAstNode[];
  clauses?: PostgresAstNode | undefined;
}>;
export type BoundSelect = BoundRange &
  Pick<SqlInput, 'fields' | 'orderBy'> &
  Readonly<{
    naturalNames?: readonly string[];
  }>;
export type SqlBinding = SqlInput | BoundRange;
export type ExpressionScope = Readonly<{
  plan: Plan;
  fields: readonly SchemaField[];
  columns: readonly PostgresAstNode[];
  purpose?: 'editable' | undefined;
  grouped?: Readonly<{ materializing: boolean }>;
}>;
export const columnName = (ordinal: number): string => `c${ordinal}`;
export function unsupported(message: string): never {
  throw new DvtSubstraitPostgresProjectionError('unsupported_shape', message);
}
export function inputColumns(input: SqlBinding, alias: string): readonly PostgresAstNode[] {
  if ('range' in input) return input.columns;
  return input.fields.map((_field, ordinal) => pgQualifiedColumnRef(alias, columnName(ordinal)));
}
export function inputRange(input: SqlBinding, alias: string): PostgresAstNode {
  if ('range' in input) return input.range;
  if (input.sharedName) return pgRangeVar({ table: input.sharedName, alias });
  return pgRangeSubselect(input.ast, alias);
}
export function selectAst(
  columns: readonly PostgresAstNode[],
  from: readonly PostgresAstNode[],
  clauses: PostgresAstNode = {}
): PostgresAstNode {
  return {
    SelectStmt: {
      targetList: columns.map((val, ordinal) => ({
        ResTarget: { name: columnName(ordinal), val },
      })),
      ...(from.length > 0 ? { fromClause: from } : {}),
      op: 'SETOP_NONE',
      limitOption: 'LIMIT_OPTION_DEFAULT',
      ...clauses,
    },
  };
}
