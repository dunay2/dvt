/** Validate the saved model as a downstream input, including mixed local and warehouse reads. */
import { ConnectedSourceRefSchema } from '@dvt/contracts';
import {
  compileModelSqlSource,
  pgColumnRef,
  pgRangeVar,
  pgString,
  resolvePostgresFieldType,
} from '@dvt/postgres-projection';
import { describe, expect, it, vi } from 'vitest';

import type { CanonicalNode } from '../../types/canonical';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import {
  readCanvasModelCompositionPublication,
  resolveCanvasModelCompositionInput,
  type CanvasModelCompositionPublication,
} from './canvasModelCompositionInput';
import {
  EDGE,
  SOURCE,
  TRANSFORM,
  projectCanvasFixtureToPostgresSql,
} from './canvasOutputProjection.test-support';

function producer(): CanonicalNode {
  const versions = {
    CommonTableExpr: {
      ctename: 'versions',
      ctematerialized: 'CTEMaterializeDefault',
      aliascolnames: [pgString('version')],
      ctequery: {
        SelectStmt: { targetList: [{ ResTarget: { val: { A_Const: { ival: { ival: 7 } } } } }] },
      },
    },
  };
  const ast = {
    SelectStmt: {
      withClause: { ctes: [versions] },
      targetList: ['order_id', 'version'].map((name) => ({
        ResTarget: { val: pgColumnRef(name) },
      })),
      fromClause: [
        {
          JoinExpr: {
            jointype: 'JOIN_INNER',
            larg: pgRangeVar({ table: 'orders' }),
            rarg: pgRangeVar({ table: 'versions' }),
          },
        },
      ],
    },
  };
  const { document } = compileModelSqlSource(ast, {
    inputs: [
      {
        nodeId: SOURCE.id,
        sqlName: 'orders',
        source: {
          names: ['raw', 'orders'],
          sourceRef: ConnectedSourceRefSchema.parse(SOURCE.metadata?.connectedSourceRef),
        },
        columns: [
          { id: 'order_id', name: 'order_id', type: resolvePostgresFieldType('integer', true) },
          { id: 'customer', name: 'customer', type: resolvePostgresFieldType('text', true) },
        ],
      },
    ],
  });
  return applyDvtSubstraitSemanticDocument(TRANSFORM, encodeDvtSubstraitSemanticDocument(document));
}

describe('Canvas literal CTE publication', () => {
  it('skips upstream metadata while the producer has no document and reads it after editing', () => {
    const read = vi.fn(() => SOURCE.metadata);
    const upstream = {
      ...SOURCE,
      get metadata() {
        return read();
      },
    };
    const publication = (model: CanonicalNode): CanvasModelCompositionPublication | null =>
      readCanvasModelCompositionPublication(model, [upstream, model], [EDGE]);
    expect(publication(TRANSFORM)).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(publication(producer())?.fields.map(({ name }) => name)).toEqual([
      'order_id',
      'version',
    ]);
    expect(read).toHaveBeenCalled();
  });

  it('offers the saved physical and local outputs to the next model on the physical connection', async () => {
    const node = producer();
    const nodes = [SOURCE, node, { ...TRANSFORM, id: 'consumer' }];
    const edge = { ...EDGE, id: 'downstream', sourceId: node.id, targetId: 'consumer' };
    const edges = [EDGE, edge];
    const input = resolveCanvasModelCompositionInput(node, nodes, edge, edges);
    expect(input?.fields.map((field) => field.name)).toEqual(['order_id', 'version']);
    expect(input?.producer?.connection.connectionId).toBe('warehouse-main');
    const sql = await projectCanvasFixtureToPostgresSql({ transformNode: node, nodes, edges });
    expect(sql).toContain('raw.orders');
    expect(sql).toContain('7');
  });

  it('still requires the exact physical dependency', () => {
    const node = producer();
    expect(readCanvasModelCompositionPublication(node, [SOURCE, node], [])).toBeNull();
    const changed = { ...SOURCE, metadata: { ...SOURCE.metadata, tableName: 'returns' } };
    expect(readCanvasModelCompositionPublication(node, [changed, node], [EDGE])).toBeNull();
  });
});
