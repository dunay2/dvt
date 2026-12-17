/** A repair may change only the verified token in the unchanged failed editor. */
import { expect, it } from 'vitest';
import type { CanonicalNode } from '../../types/canonical';
import { buildSqlWorksheetTestExecution } from './sqlWorksheet.test-fixtures';
import {
  createSqlWorksheetState,
  projectRestoredSqlWorksheet,
  type SqlWorksheetState,
} from './sqlWorksheetState';
import { projectSqlWorksheetRepairs } from './sqlWorksheetRelationRecovery';

const connection = {
  id: 'warehouse',
  name: 'Warehouse',
  type: 'postgres',
  database: 'analytics',
} as const;
const sql = "/* orders */ SELECT orders.id FROM orders WHERE 'orders' <> ''";
const startOffset = sql.indexOf('orders WHERE');
const endOffset = startOffset + 'orders'.length;
const { connectionRef } = buildSqlWorksheetTestExecution();

function source(schema: string, connectionId: string = connection.id): CanonicalNode {
  return {
    id: schema,
    name: 'A display label',
    pluginId: 'dvt',
    kind: 'dvt:source',
    role: 'input',
    status: 'idle',
    tags: [],
    metadata: {
      connectedSourceRef: {
        schemaVersion: 'connected-source-ref.v1',
        connectionRef: { ...connectionRef, connectionId },
        sourceObjectId: 'orders',
      },
      schema,
      tableName: 'orders',
      columns: [{ name: 'id', type: 'integer', nullable: false }],
    },
  };
}

function restored(start = startOffset, end = endOffset, query = sql): SqlWorksheetState {
  const message = 'Unresolved relation.';
  return projectRestoredSqlWorksheet(createSqlWorksheetState(), {
    ...buildSqlWorksheetTestExecution(),
    sql: query,
    status: 'failed',
    rowCount: 0,
    truncated: false,
    columns: [],
    error: {
      code: 'undefined_table',
      message,
      diagnostics: [{ message, startOffset: start, endOffset: end }],
    },
  });
}

it('offers unique physical tables from the active connection and keeps every other occurrence', () => {
  const state = restored();
  const options = projectSqlWorksheetRepairs(state, connection, [
    source('stage'),
    source('foreign', 'archive'),
    source('stage'),
    source('sales"team'),
  ]);
  expect(options.map((item) => item.insertion.fragment)).toEqual([
    '"stage"."orders"',
    '"sales""team"."orders"',
  ]);
  expect(options[0]?.sql).toBe(
    `/* orders */ SELECT orders.id FROM "stage"."orders" WHERE 'orders' <> ''`
  );
  expect(state.execution?.sql).toBe(sql);
});

it.each([
  { ...restored(), sql: sql + ' ' },
  { ...restored(), connectionId: 'foreign' },
  { ...restored(), limit: 10 },
  { ...restored(), pending: { kind: 'execute' as const, id: 5 } },
  restored(0, endOffset),
  restored(startOffset, sql.length + 1),
  createSqlWorksheetState(),
])('withholds corrections on stale or invalid evidence %#', (state) => {
  expect(projectSqlWorksheetRepairs(state, connection, [source('stage')])).toEqual([]);
});

it.each([
  ['ventas_año', 'ventas_año'],
  ['ÁREA_🦅', 'Área_🦅'],
  ['"Año""Venta"', 'Año"Venta'],
])('resolves %s against its PostgreSQL name', (identifier, name) => {
  const prefix = 'SELECT * FROM ';
  const sqlText = prefix + identifier;
  const state = restored(prefix.length, sqlText.length, sqlText);
  const node = source('datos');
  const table = { ...node, metadata: { ...node.metadata, tableName: name } };
  const repairs = projectSqlWorksheetRepairs(state, connection, [table]);
  expect(repairs.map((r) => r.sql)).toEqual([`${prefix}"datos"."${name.replaceAll('"', '""')}"`]);
});

it('does not trust a matching display name or a replacement connection', () => {
  expect(
    projectSqlWorksheetRepairs(restored(), connection, [
      { ...source('stage'), name: 'orders', metadata: {} },
    ])
  ).toEqual([]);
  expect(
    projectSqlWorksheetRepairs(restored(), { ...connection, id: 'new' }, [source('stage')])
  ).toEqual([]);
});
