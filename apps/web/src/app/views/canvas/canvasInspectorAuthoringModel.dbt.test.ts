import { describe, expect, it } from 'vitest';
import {
  applyCanvasInspectorNodeDraft,
  createCanvasInspectorNodeDraft,
  validateCanvasInspectorNodeDraft,
} from './canvasInspectorAuthoringModel';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';

describe('dbt inspector models and tests', () => {
  it('accepts DBT model metadata without a writable SQL field', () => {
    expect(
      validateCanvasInspectorNodeDraft({
        name: 'Orders Model',
        description: '',
        tags: [],
        dbt: {
          packageName: 'analytics',
          sourceName: 'raw',
          schemaName: 'raw',
          tableName: 'orders',
          materialized: 'view',
          selectedSourceId: 'source-orders',
          projectionColumns: null,
        },
      })
    ).toEqual({});
  });

  it('accepts one connected DBT model origin without duplicate selection metadata', () => {
    const source: CanonicalNode = {
      id: 'source-orders',
      name: 'Orders source',
      pluginId: 'dvt',
      kind: 'dvt:source',
      role: 'input',
      status: 'idle',
      tags: [],
      metadata: { dbt: { packageName: 'analytics', sourceName: 'raw' } },
    };
    const model: CanonicalNode = {
      id: 'model-orders',
      name: 'Orders model',
      pluginId: 'dvt',
      kind: 'dvt:transform',
      role: 'transform',
      status: 'idle',
      tags: [],
      metadata: { dbt: { packageName: 'analytics', materialized: 'view' } },
    };
    const edges: readonly CanonicalEdge[] = [
      {
        id: 'source-orders-model-orders',
        sourceId: source.id,
        targetId: model.id,
        relation: 'lineage',
      },
    ];
    const draft = {
      ...createCanvasInspectorNodeDraft(model),
      dbt: {
        ...createCanvasInspectorNodeDraft(model).dbt!,
        selectedSourceId: '',
      },
    };
    const context = { node: model, nodes: [source, model], edges };

    expect(validateCanvasInspectorNodeDraft(draft, context)).toEqual({});
    expect(
      validateCanvasInspectorNodeDraft(
        { ...draft, dbt: { ...draft.dbt, selectedSourceId: 'detached-source' } },
        context
      )
    ).toEqual({ dbt: { selectedSourceId: 'dbt_source_required' } });
    expect(
      validateCanvasInspectorNodeDraft(
        { ...draft, dbt: { ...draft.dbt, selectedSourceId: source.id } },
        context
      )
    ).toEqual({});
  });

  it('rejects a blank DBT model origin when connected origins are ambiguous', () => {
    const firstSource: CanonicalNode = {
      id: 'source-orders',
      name: 'Orders source',
      pluginId: 'dvt',
      kind: 'dvt:source',
      role: 'input',
      status: 'idle',
      tags: [],
      metadata: { dbt: { packageName: 'analytics', sourceName: 'raw' } },
    };
    const secondSource: CanonicalNode = {
      ...firstSource,
      id: 'source-refunds',
      name: 'Refunds source',
    };
    const model: CanonicalNode = {
      id: 'model-orders',
      name: 'Orders model',
      pluginId: 'dvt',
      kind: 'dvt:transform',
      role: 'transform',
      status: 'idle',
      tags: [],
      metadata: { dbt: { packageName: 'analytics', materialized: 'view' } },
    };
    const draft = createCanvasInspectorNodeDraft(model);
    const edges: readonly CanonicalEdge[] = [firstSource, secondSource].map((source) => ({
      id: `${source.id}-${model.id}`,
      sourceId: source.id,
      targetId: model.id,
      relation: 'lineage',
    }));

    expect(
      validateCanvasInspectorNodeDraft(draft, {
        node: model,
        nodes: [firstSource, secondSource, model],
        edges,
      })
    ).toEqual({ dbt: { selectedSourceId: 'dbt_source_required' } });
  });

  it('uses a dedicated DBT test draft without irrelevant source or model fields', () => {
    const node: CanonicalNode = {
      id: 'dbt-test-1',
      name: 'Orders key required',
      pluginId: 'dbt',
      kind: 'dbt:test',
      role: 'check',
      status: 'idle',
      tags: [],
      metadata: {
        dbtTest: {
          testType: 'not_null',
          targetModelId: 'dbt-model-1',
          targetColumn: 'order_id',
          severity: 'error',
        },
      },
    };

    const draft = createCanvasInspectorNodeDraft(node);

    expect(draft.dbt).toBeUndefined();
    expect(draft.dbtTest).toEqual({
      testType: 'not_null',
      targetModelId: 'dbt-model-1',
      targetColumn: 'order_id',
      severity: 'error',
    });
    expect(validateCanvasInspectorNodeDraft(draft)).toEqual({});
    expect(applyCanvasInspectorNodeDraft(node, draft)).toEqual(node);
  });

  it('binds a DBT test target and column to the connected model graph', () => {
    const firstModel: CanonicalNode = {
      id: 'dbt-model-orders',
      name: 'Orders',
      pluginId: 'dvt',
      kind: 'dvt:transform',
      role: 'transform',
      status: 'idle',
      tags: [],
      metadata: {
        dbt: { packageName: 'analytics', materialized: 'view' },
        columns: [{ name: 'order_id', type: 'bigint' }],
      },
    };
    const secondModel: CanonicalNode = {
      ...firstModel,
      id: 'dbt-model-customers',
      name: 'Customers',
      metadata: {
        dbt: { packageName: 'analytics', materialized: 'view' },
        columns: [{ name: 'customer_id', type: 'bigint' }],
      },
    };
    const testNode: CanonicalNode = {
      id: 'dbt-test-key',
      name: 'Key required',
      pluginId: 'dbt',
      kind: 'dbt:test',
      role: 'check',
      status: 'idle',
      tags: [],
    };
    const edges: readonly CanonicalEdge[] = [firstModel, secondModel].map((model) => ({
      id: `${model.id}-${testNode.id}`,
      sourceId: model.id,
      targetId: testNode.id,
      relation: 'validation',
    }));
    const context = { node: testNode, nodes: [firstModel, secondModel, testNode], edges };
    const draft = {
      ...createCanvasInspectorNodeDraft(testNode),
      dbtTest: {
        testType: 'not_null',
        targetModelId: firstModel.id,
        targetColumn: 'order_id',
        severity: 'error',
      },
    };

    expect(validateCanvasInspectorNodeDraft(draft, context)).toEqual({});
    expect(
      validateCanvasInspectorNodeDraft(
        { ...draft, dbtTest: { ...draft.dbtTest, targetModelId: 'detached-model' } },
        context
      )
    ).toEqual({ dbtTest: { targetModelId: 'dbt_test_target_required' } });
    expect(
      validateCanvasInspectorNodeDraft(
        { ...draft, dbtTest: { ...draft.dbtTest, targetModelId: secondModel.id } },
        context
      )
    ).toEqual({ dbtTest: { targetColumn: 'dbt_test_column_not_declared' } });
  });

  it('accepts a DBT test column projected through its connected generated model', () => {
    const sourceNode: CanonicalNode = {
      id: 'dbt-source-orders',
      name: 'Raw orders',
      pluginId: 'dvt',
      kind: 'dvt:source',
      role: 'input',
      status: 'idle',
      tags: [],
      metadata: {
        dbt: { packageName: 'analytics', sourceName: 'raw' },
        columns: [{ name: 'order_id', type: 'bigint' }],
      },
    };
    const modelNode: CanonicalNode = {
      id: 'dbt-model-orders',
      name: 'Orders',
      pluginId: 'dvt',
      kind: 'dvt:transform',
      role: 'transform',
      status: 'idle',
      tags: [],
      metadata: { dbt: { packageName: 'analytics', materialized: 'view' } },
    };
    const testNode: CanonicalNode = {
      id: 'dbt-test-key',
      name: 'Key required',
      pluginId: 'dbt',
      kind: 'dbt:test',
      role: 'check',
      status: 'idle',
      tags: [],
    };
    const edges: readonly CanonicalEdge[] = [
      {
        id: 'source-model',
        sourceId: sourceNode.id,
        targetId: modelNode.id,
        relation: 'lineage',
      },
      {
        id: 'model-test',
        sourceId: modelNode.id,
        targetId: testNode.id,
        relation: 'validation',
      },
    ];
    const draft = {
      ...createCanvasInspectorNodeDraft(testNode),
      dbtTest: {
        testType: 'not_null',
        targetModelId: modelNode.id,
        targetColumn: 'order_id',
        severity: 'error',
      },
    };

    expect(
      validateCanvasInspectorNodeDraft(draft, {
        node: testNode,
        nodes: [sourceNode, modelNode, testNode],
        edges,
      })
    ).toEqual({});
  });
});
