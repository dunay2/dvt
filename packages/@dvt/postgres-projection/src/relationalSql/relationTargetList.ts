/** Preserve emit ordinals and hidden ORDER BY columns across a lowered SELECT. */
import type { RelCommon } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { SchemaField } from '@dvt/substrait-analysis';

import { pgQualifiedColumnRef, type PostgresAstNode } from '../postgresAst.js';
import type { DvtPostgresOrderKey } from '../sortFetchPostgresProjection.js';

import { orderClause } from './ordering.js';
import { columnName, selectAst, unsupported, type SqlInput } from './scope.js';

type OrderExpression = Omit<DvtPostgresOrderKey, 'name'> & { expression: PostgresAstNode };
export type RelationBody = Readonly<{
  columns: readonly PostgresAstNode[];
  from: readonly PostgresAstNode[];
  clauses?: PostgresAstNode;
  order?: readonly OrderExpression[];
}>;

export function inheritRelationOrder(
  inputs: readonly SqlInput[],
  columns: readonly PostgresAstNode[]
): readonly OrderExpression[] {
  if (inputs.length !== 1) return [];
  return inputs[0]!.orderBy.map((key) => ({
    ...key,
    expression: /^c\d+$/.test(key.name)
      ? columns[Number(key.name.slice(1))]!
      : pgQualifiedColumnRef('i0', key.name),
  }));
}

function emittedColumns(
  columns: RelationBody['columns'],
  common: RelCommon | undefined
): RelationBody['columns'] {
  if (common?.emitKind.case !== 'emit') return columns;
  return common.emitKind.value.outputMapping.map(
    (ordinal) => columns[ordinal] ?? unsupported('Emit ordinal is outside the SQL input.')
  );
}

export function renderRelationBody({
  body,
  common,
  fields,
  unavailableOutputOrdinals,
}: {
  body: RelationBody;
  common: RelCommon | undefined;
  fields: readonly SchemaField[];
  unavailableOutputOrdinals: ReadonlySet<number> | undefined;
}): SqlInput {
  const selected = emittedColumns(body.columns, common);
  if (selected.length !== fields.length || selected.length === 0)
    return unsupported('SQL output schema differs from Substrait or has no fields.');
  const targets = selected.flatMap((val, ordinal) =>
    unavailableOutputOrdinals?.has(ordinal)
      ? []
      : [{ ResTarget: { name: columnName(ordinal), val } }]
  );
  const orderBy = (body.order ?? []).map(({ expression, direction, nulls }, ordinal) => {
    const visible = selected.indexOf(expression);
    const name = visible >= 0 ? columnName(visible) : `o${ordinal}`;
    if (visible < 0) targets.push({ ResTarget: { name, val: expression } });
    return { name, direction, nulls };
  });
  const ast = selectAst(selected, body.from, {
    ...body.clauses,
    targetList: targets,
    ...(orderBy.length === 0 ? {} : { sortClause: orderClause(orderBy) }),
  });
  return { ast, fields, orderBy };
}
