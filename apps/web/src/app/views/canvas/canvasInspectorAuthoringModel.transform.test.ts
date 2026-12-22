import { describe, expect, it } from 'vitest';
import {
  applyCanvasInspectorNodeDraft,
  createCanvasInspectorNodeDraft,
  hasCanvasInspectorNodeDraftChanges,
  validateCanvasInspectorNodeDraft,
} from './canvasInspectorAuthoringModel';
import type { CanonicalNode } from '../../types/canonical';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import {
  createDvtSubstraitProjectionDraft,
  encodeDvtSubstraitProjectionDocument,
  resolveDvtSubstraitProjectionSource,
} from './canvasDvtSubstraitProjection';
import { createDvtTransformAuthoringMetadata } from './canvasDvtTransformAuthoring';
import {
  buildDvtNode,
  buildUnsupportedSemanticTransform,
} from './canvasInspectorAuthoringModel.test-support';

function storedRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null)
    throw new Error('Expected persisted semantic metadata.');
  if (Array.isArray(value)) throw new Error('Expected metadata object.');
  return value as Record<string, unknown>;
}

describe('canonical transform authoring', () => {
  it('roundtrips native Transform materialization through metadata.config without a dbt profile', () => {
    const node = buildDvtNode('dvt:transform', {
      config: { owner: 'finance', materialized: 'table' },
    });
    const draft = createCanvasInspectorNodeDraft(node);

    expect(draft.dvt).toEqual({
      kind: 'transform',
      mode: 'uninitialized',
      materialized: 'table',
    });
    expect(validateCanvasInspectorNodeDraft(draft)).toEqual({});

    const editedDraft = {
      ...draft,
      dvt: { ...draft.dvt!, materialized: 'view' },
    };
    const applied = applyCanvasInspectorNodeDraft(node, editedDraft);

    expect(applied.metadata).toEqual({
      config: { owner: 'finance', materialized: 'view' },
    });
    expect(applied.metadata).not.toHaveProperty('dbt');
    expect(createCanvasInspectorNodeDraft(applied).dvt).toEqual({
      kind: 'transform',
      mode: 'uninitialized',
      materialized: 'view',
    });
  });

  it('rejects unsupported native Transform materialization without accepting a dbt mode', () => {
    const draft = createCanvasInspectorNodeDraft(buildDvtNode('dvt:transform'));
    if (draft.dvt?.kind !== 'transform') throw new Error('Expected Transform authoring.');

    expect(
      validateCanvasInspectorNodeDraft({
        ...draft,
        dvt: { ...draft.dvt, materialized: 'incremental' },
      })
    ).toEqual({
      dvt: { materialization: 'dvt_materialization_invalid' },
    });
  });

  it('roundtrips a connected-field Substrait projection through the inspector draft', () => {
    const source: CanonicalNode = {
      id: 'source_orders',
      name: 'Orders',
      pluginId: 'dvt',
      kind: 'dvt:source',
      role: 'input',
      status: 'idle',
      tags: [],
      metadata: {
        schema: 'raw',
        tableName: 'orders',
        connectedSourceRef: {
          schemaVersion: 'connected-source-ref.v1',
          connectionRef: {
            schemaVersion: 'connection-ref.v1',
            connectionId: 'warehouse-main',
            provider: 'postgres',
          },
          sourceObjectId: 'raw.orders',
        },
        columns: [{ name: 'order_id', type: 'integer' }],
      },
    };
    const projectionSource = resolveDvtSubstraitProjectionSource(source);
    if (projectionSource == null) throw new Error('Expected a connected source fixture.');
    const node = applyDvtSubstraitSemanticDocument(
      buildDvtNode('dvt:transform'),
      encodeDvtSubstraitProjectionDocument(
        createDvtSubstraitProjectionDraft({
          source: projectionSource,
          targetNodeId: 'node_transform',
          outputs: [{ fieldId: 'output:order_id', name: 'order_id', sourceFieldName: 'order_id' }],
        })
      )
    );

    const draft = createCanvasInspectorNodeDraft(node);

    expect(draft.dvt).toMatchObject({ kind: 'transform', mode: 'substrait', shape: 'projection' });
    const applied = applyCanvasInspectorNodeDraft(node, draft);
    expect(applied).toMatchObject(node);
    expect(applied.metadata).toMatchObject({ config: { materialized: 'view' } });
  });

  it('keeps unsupported canonical semantics intact while recovering Inspector authoring locally', () => {
    const node = buildUnsupportedSemanticTransform();

    expect(() => createDvtTransformAuthoringMetadata(node)).toThrow(
      'Unsupported canonical Substrait relation shape.'
    );

    const draft = createCanvasInspectorNodeDraft(node);
    expect(draft).toMatchObject({
      name: 'Clean orders',
      semanticAuthoringIssue: 'unsupported_shape',
    });
    expect(draft).not.toHaveProperty('dvt');
    expect(hasCanvasInspectorNodeDraftChanges(node, draft)).toBe(false);

    const applied = applyCanvasInspectorNodeDraft(node, {
      ...draft,
      name: 'Recovered orders',
    });
    expect(applied.name).toBe('Recovered orders');
    expect(applied.metadata?.transformAuthoring).toEqual(node.metadata?.transformAuthoring);
  });

  it('reports an invalid canonical document locally without mutating its stored authority', () => {
    const node = buildUnsupportedSemanticTransform();
    const authority = storedRecord(node.metadata?.transformAuthoring);
    const semanticDocument = storedRecord(authority.semanticDocument);
    const semanticPlan = storedRecord(semanticDocument.semanticPlan);
    const invalidAuthority = {
      ...authority,
      semanticDocument: {
        ...semanticDocument,
        semanticPlan: { ...semanticPlan, sha256: '0'.repeat(64) },
      },
    };
    const invalidNode: CanonicalNode = {
      ...node,
      metadata: { ...node.metadata, transformAuthoring: invalidAuthority },
    };

    expect(createCanvasInspectorNodeDraft(invalidNode)).toMatchObject({
      name: 'Clean orders',
      semanticAuthoringIssue: 'invalid_document',
    });
    expect(invalidNode.metadata?.transformAuthoring).toEqual(invalidAuthority);
  });
});
