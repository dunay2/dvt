import type { Edge } from '@xyflow/react';
import { DVT_TRANSFORM_AUTHORING_MODE } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import { getPluginPortMap } from '../../plugins/registry';
import type { CanonicalNode } from '../../types/canonical';
import {
  resolveCanvasAlgebraicCompositionOperations,
  resolveCanvasAlgebraicCompositionTransaction,
} from './canvasAlgebraicComposition';
import type { CanvasDraftSession } from './canvasDraftSession';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { SetRel_SetOp } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { decodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { resolveConnectedSetEntry } from './canvasConnectedRelationInputs';

const FIELDS = ['customer_id', 'name', 'country'] as const;

function source(id: string, type = 'string'): CanonicalNode {
  return {
    id,
    name: id,
    pluginId: 'dvt',
    kind: 'dvt:source',
    role: 'input',
    status: 'idle',
    tags: [],
    metadata: {
      schema: 'raw',
      tableName: id,
      columns: FIELDS.map((name) => ({ name, type, nullable: true })),
      connectedSourceRef: {
        schemaVersion: 'connected-source-ref.v1',
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          connectionId: 'warehouse-main',
          provider: 'postgres',
        },
        sourceObjectId: `raw.${id}`,
      },
    },
  };
}

function transform(): CanonicalNode {
  return {
    id: 'all-customers',
    name: 'All customers',
    pluginId: 'dvt',
    kind: 'dvt:transform',
    role: 'transform',
    status: 'idle',
    tags: [],
  };
}

function composedIndex(
  session: CanvasDraftSession,
  targetId: string
): ReturnType<typeof deriveSubstraitSchemas>['index'] {
  const composedNode = session.localNodeCatalog?.[targetId];
  if (composedNode == null) throw new Error('Expected composed Transform.');
  const authority = readDvtTransformAuthoringAuthority(composedNode)!;
  if (authority.mode !== DVT_TRANSFORM_AUTHORING_MODE.substrait) {
    throw new Error('Expected Substrait authority.');
  }
  const { index } = deriveSubstraitSchemas(
    decodeDvtSubstraitSemanticDocument(authority.semanticDocument)
  );
  return index;
}

describe('Canvas algebraic composition', () => {
  it.each([
    ['numeric(10,2)', 'numeric(12,2)', false],
    ['character(8)', 'character(9)', false],
    ['timestamp(1) without time zone', 'timestamp(2) without time zone', false],
    ['numeric(10,2)', 'decimal(10,2)', true],
  ] as const)('checks both SET declarations %s and %s', (leftType, rightType, allowed) => {
    const sources = [source('first', leftType), source('second', rightType)];
    const targetNode = transform();
    const entry = resolveConnectedSetEntry({
      targetNode,
      nodes: [...sources, targetNode],
      edges: sources.map((node) => ({
        id: node.id,
        relation: 'lineage',
        sourceId: node.id,
        targetId: targetNode.id,
      })),
    });
    expect(entry !== null).toBe(allowed);
  });
  it('adds the second dependency and persists one canonical UNION ALL', async () => {
    const north = source('customers-north');
    const south = source('customers-south');
    const target = transform();
    const visibleEdges = [{ sourceId: north.id, targetId: target.id }];
    const draftSession: CanvasDraftSession = {
      syncState: 'editing',
      baseline: { record: null },
      draftRevision: 'rev-1',
      workingSet: {
        visibleNodeIds: [north.id, south.id, target.id],
        visibleEdges,
        pendingExplicitNodeIds: [],
      },
    };
    const edges: Edge[] = [{ id: 'north-target', source: north.id, target: target.id }];
    const state = {
      canonicalNodesById: new Map([
        [north.id, north],
        [south.id, south],
        [target.id, target],
      ]),
      draftSession,
      edges,
      pluginPortMap: getPluginPortMap(),
      sourceNodeId: south.id,
      targetNodeId: target.id,
    };

    const operations = resolveCanvasAlgebraicCompositionOperations(state);
    expect(operations).not.toContain('inner_join');
    expect(operations).toEqual(
      expect.arrayContaining([
        'union_all',
        'union_distinct',
        'intersect_distinct',
        'except_distinct',
        'intersect_all',
        'except_all',
      ])
    );
    const transaction = await resolveCanvasAlgebraicCompositionTransaction({
      ...state,
      operation: 'union_all',
    });
    if (transaction.outcome !== 'created') throw new Error('Expected created composition.');
    const index = composedIndex(transaction.draftSession, target.id);
    const root = index.relations.get(index.rootId)!;
    expect(root.inputs.map((id) => index.relations.get(id)!.binding.displayName)).toEqual([
      north.id,
      south.id,
    ]);
    expect(root.fields.map((field) => field.displayName)).toEqual(FIELDS);
    expect(root.relation.relType.case === 'set' && root.relation.relType.value.op).toBe(
      SetRel_SetOp.UNION_ALL
    );
    expect(transaction.draftSession.workingSet.visibleEdges).toEqual([
      ...visibleEdges,
      { sourceId: south.id, targetId: target.id },
    ]);
  });

  it('does not replace an authored Transform when another card is dropped on it', async () => {
    const north = source('customers-north');
    const south = source('customers-south');
    const target = {
      ...transform(),
      metadata: { sql: 'select customer_id from raw.customers_north' },
    };
    const visibleEdges = [{ sourceId: north.id, targetId: target.id }];
    const draftSession: CanvasDraftSession = {
      syncState: 'editing',
      baseline: { record: null },
      draftRevision: 'rev-1',
      workingSet: {
        visibleNodeIds: [north.id, south.id, target.id],
        visibleEdges,
        pendingExplicitNodeIds: [],
      },
    };
    const state = {
      canonicalNodesById: new Map([
        [north.id, north],
        [south.id, south],
        [target.id, target],
      ]),
      draftSession,
      edges: [{ id: 'north-target', source: north.id, target: target.id }],
      pluginPortMap: getPluginPortMap(),
      sourceNodeId: south.id,
      targetNodeId: target.id,
    };

    expect(resolveCanvasAlgebraicCompositionOperations(state)).toEqual([]);
    expect(
      await resolveCanvasAlgebraicCompositionTransaction({ ...state, operation: 'union_all' })
    ).toEqual({ outcome: 'noop', rejection: { code: 'operation_not_available' } });
    expect(draftSession.workingSet.visibleEdges).toEqual(visibleEdges);
  });
});
