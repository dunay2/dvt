import { describe, expect, it } from 'vitest';
import { JoinRel_JoinType } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { DvtTransformResultTargetV1 } from '@dvt/contracts';

import type { CanonicalNode } from '../../types/canonical';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import {
  applyDvtTransformAuthoringMetadata,
  createDvtTransformAuthoringMetadata,
  validateDvtTransformAuthoringMetadata,
} from './canvasDvtTransformAuthoring';
import {
  createDvtSubstraitProjectionDraft,
  encodeDvtSubstraitProjectionDocument,
} from './canvasDvtSubstraitProjection';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { createCustomerOrdersJoin } from './canvasJoin.test-support';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import type { ConnectedRelationSource } from './canvasSourceRelation';
import { createSourceCross } from './canvasSourceCross';

const target: DvtTransformResultTargetV1 = {
  schemaVersion: 'dvt-transform-result-target.v1',
  connectionRef: {
    schemaVersion: 'connection-ref.v1',
    connectionId: 'warehouse-a',
    provider: 'postgres',
  },
  schema: 'analytics',
  relation: 'orders_enriched',
};
const node: CanonicalNode = {
  id: 'transform-1',
  name: 'Orders',
  pluginId: 'dvt',
  kind: 'dvt:transform',
  role: 'transform',
  status: 'idle',
  tags: [],
  metadata: { config: { materialized: 'table' }, columns: [{ name: 'order_id', type: 'string' }] },
};

describe('Transform result destination metadata', () => {
  it('restores and persists CROSS JOIN as the canonical CrossRel authoring shape', () => {
    const input = (nodeId: string): CanvasDvtCompositionInput => ({
      nodeId,
      schema: 'raw',
      table: nodeId,
      sourceRef: {
        schemaVersion: 'connected-source-ref.v1' as const,
        connectionRef: target.connectionRef,
        sourceObjectId: `raw.${nodeId}`,
      },
      fields: [{ name: 'id', dataType: 'string', joinDataType: 'string' as const, nullable: true }],
    });
    const semanticNode = applyDvtSubstraitSemanticDocument(
      node,
      encodeDvtSubstraitSemanticDocument(createSourceCross([input('sizes'), input('colours')]))
    );

    const metadata = createDvtTransformAuthoringMetadata(semanticNode);

    expect(metadata).toMatchObject({ mode: 'substrait', shape: 'cross_join' });
    expect(applyDvtTransformAuthoringMetadata(semanticNode, metadata)).toEqual(semanticNode);
  });

  it.each([
    [JoinRel_JoinType.LEFT, 'left_join'],
    [JoinRel_JoinType.RIGHT, 'right_join'],
    [JoinRel_JoinType.OUTER, 'full_outer_join'],
    [JoinRel_JoinType.LEFT_SEMI, 'left_semi_join'],
    [JoinRel_JoinType.LEFT_ANTI, 'left_anti_join'],
    [JoinRel_JoinType.RIGHT_SEMI, 'right_semi_join'],
    [JoinRel_JoinType.RIGHT_ANTI, 'right_anti_join'],
  ] as const)('restores and persists %s as the canonical %s authoring shape', (joinType, shape) => {
    const source = (id: string, table: string): ConnectedRelationSource => ({
      nodeId: id,
      schema: 'raw',
      table,
      sourceRef: {
        schemaVersion: 'connected-source-ref.v1' as const,
        connectionRef: target.connectionRef,
        sourceObjectId: `raw.${table}`,
      },
    });
    const semanticNode = applyDvtSubstraitSemanticDocument(
      node,
      encodeDvtSubstraitSemanticDocument(
        createCustomerOrdersJoin({
          left: source('orders', 'orders'),
          right: source('clients', 'clients'),
          targetNodeId: node.id,
          joinType,
        })
      )
    );

    const metadata = createDvtTransformAuthoringMetadata(semanticNode);

    expect(metadata).toMatchObject({ mode: 'substrait', shape });
    expect(applyDvtTransformAuthoringMetadata(semanticNode, metadata)).toEqual(semanticNode);
  });

  it('keeps canonical semantics and output identities when configuring a result target', () => {
    const projection = createDvtSubstraitProjectionDraft({
      targetNodeId: node.id,
      source: {
        nodeId: 'source-1',
        schema: 'raw',
        table: 'orders',
        fields: [{ name: 'order_id', dataType: 'string' }],
        sourceRef: {
          schemaVersion: 'connected-source-ref.v1',
          connectionRef: target.connectionRef,
          sourceObjectId: 'raw.orders',
        },
      },
      outputs: [{ fieldId: 'order-id', name: 'order_id', sourceFieldName: 'order_id' }],
    });
    const semanticNode = applyDvtSubstraitSemanticDocument(
      node,
      encodeDvtSubstraitProjectionDocument(projection)
    );
    const updated = applyDvtTransformAuthoringMetadata(semanticNode, {
      ...createDvtTransformAuthoringMetadata(semanticNode),
      resultTarget: target,
    });
    expect(updated.metadata?.transformAuthoring).toEqual(semanticNode.metadata?.transformAuthoring);
    expect(createDvtTransformAuthoringMetadata(updated)).toMatchObject({
      mode: 'substrait',
      resultTarget: target,
    });
  });

  it('does not invent a target for an existing Transform', () => {
    const draft = createDvtTransformAuthoringMetadata(node);
    expect(draft).not.toHaveProperty('resultTarget');
    expect(applyDvtTransformAuthoringMetadata(node, draft)).toEqual(node);
  });

  it('persists and restores an explicitly authored target without changing other metadata', () => {
    const authored = applyDvtTransformAuthoringMetadata(node, {
      ...createDvtTransformAuthoringMetadata(node),
      resultTarget: target,
    });
    expect(authored.metadata).toEqual({
      ...node.metadata,
      config: { materialized: 'table', resultTarget: target },
    });
    expect(createDvtTransformAuthoringMetadata(authored)).toMatchObject({ resultTarget: target });
  });

  it('allows explicit removal and preserves disposition and columns', () => {
    const configured = {
      ...node,
      metadata: { ...node.metadata, config: { materialized: 'table', resultTarget: target } },
    };
    const draft = { ...createDvtTransformAuthoringMetadata(configured), resultTarget: null };
    expect(applyDvtTransformAuthoringMetadata(configured, draft)).toEqual(node);
  });

  it('preserves a saved target when a semantic edit does not address destination', () => {
    const configured = {
      ...node,
      metadata: { ...node.metadata, config: { materialized: 'table', resultTarget: target } },
    };
    expect(
      applyDvtTransformAuthoringMetadata(configured, createDvtTransformAuthoringMetadata(node))
    ).toEqual(configured);
  });

  it.each([
    { ...target, schema: '' },
    { ...target, relation: ' bad ' },
  ])('refuses malformed drafts without changing the node', (resultTarget) => {
    const draft = { ...createDvtTransformAuthoringMetadata(node), resultTarget };
    expect(validateDvtTransformAuthoringMetadata(draft)).not.toEqual({});
    expect(applyDvtTransformAuthoringMetadata(node, draft)).toBe(node);
  });

  it.each([
    ['', '  ', { schema: 'dvt_schema_required', table: 'dvt_table_required' }],
    ['public', '', { table: 'dvt_table_required' }],
    [
      'pub\u0000lic',
      'bad ',
      { schema: 'dvt_identifier_invalid', table: 'dvt_identifier_whitespace' },
    ],
    ['public', 'á'.repeat(32), { table: 'dvt_identifier_too_long' }],
  ])('explains why the destination fields cannot be applied', (schema, relation, errors) => {
    const draft = {
      ...createDvtTransformAuthoringMetadata(node),
      resultTarget: { ...target, schema, relation },
    };
    expect(validateDvtTransformAuthoringMetadata(draft)).toEqual(errors);
    expect(applyDvtTransformAuthoringMetadata(node, draft)).toBe(node);
  });

  it('does not silently erase malformed persisted target metadata', () => {
    expect(() =>
      createDvtTransformAuthoringMetadata({
        ...node,
        metadata: { config: { materialized: 'table', resultTarget: null } },
      })
    ).toThrow();
  });
});
