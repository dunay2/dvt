/** Reproduce a ranked subquery using the same translator as SQL conversion. */
import { windowOutputAliases } from './canvasWindowAlias';
import { describe, it, expect } from 'vitest';
import {
  compileModelSqlSource,
  pgColumnRef,
  pgRangeSubselect,
  pgRangeVar,
  sourceFieldType,
  type ModelSqlSourceContext,
} from '@dvt/postgres-projection';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
const input: ModelSqlSourceContext['inputs'][number] = {
  nodeId: 'orders',
  sqlName: 'orders',
  columns: ['id', 'country'].map((name) => ({
    id: name,
    name,
    type: sourceFieldType('string', true),
  })),
  source: {
    names: ['public', 'orders'],
    sourceRef: {
      schemaVersion: 'connected-source-ref.v1',
      connectionRef: {
        schemaVersion: 'connection-ref.v1',
        provider: 'postgres',
        connectionId: 'warehouse',
      },
      sourceObjectId: 'public.orders',
    },
  },
};

function ranking(outputs: string[]): ReturnType<typeof deriveSubstraitSchemas>['index'] {
  const window = {
    FuncCall: {
      funcname: [{ String: { sval: 'row_number' } }],
      over: {
        frameOptions: 1058,
        partitionClause: [pgColumnRef('country')],
        orderClause: [{ SortBy: { node: pgColumnRef('id') } }],
      },
    },
  };
  const inner = {
    SelectStmt: {
      op: 'SETOP_NONE',
      targetList: [{ ResTarget: { val: window, name: 'puesto' } }],
      fromClause: [pgRangeVar({ table: 'orders' })],
    },
  };
  const targetList = outputs.map((name) => ({ ResTarget: { val: pgColumnRef('puesto'), name } }));
  const ast = {
    SelectStmt: { op: 'SETOP_NONE', targetList, fromClause: [pgRangeSubselect(inner, 'ranked')] },
  };
  const { document } = compileModelSqlSource(ast, { inputs: [input] });
  return deriveSubstraitSchemas(document).index;
}
describe('published aliases of window expressions', () => {
  it('traces an unambiguous result without renaming the expression', () => {
    const index = ranking(['puesto']);
    const fields = [...index.fields.values()];
    const internal = fields.find((field) => field.displayName === 'row_number')!;
    expect(
      windowOutputAliases(fields, index.rootId, internal.relationId).get(internal.fieldId)
    ).toBe('puesto');
    expect(internal.displayName).toBe('row_number');
  });
  it('does not guess between two output aliases of the same window', () => {
    const index = ranking(['primero', 'segundo']);
    const fields = [...index.fields.values()];
    const internal = fields.find((field) => field.displayName === 'row_number')!;
    expect(windowOutputAliases(fields, index.rootId, internal.relationId).size).toBe(0);
  });
});
