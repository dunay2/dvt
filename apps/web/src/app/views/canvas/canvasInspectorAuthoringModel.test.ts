import { CANVAS_AUTHORING_FIELD_LIMITS_V1 } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';
import {
  applyCanvasInspectorNodeDraft,
  areCanvasInspectorNodeDraftsEqual,
  canonicalizeCanvasInspectorNodeDraft,
  createCanvasInspectorNodeDraft,
  hasCanvasInspectorNodeDraftChanges,
  validateCanvasInspectorNodeDraft,
} from './canvasInspectorAuthoringModel';
import type { CanonicalNode } from '../../types/canonical';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import {
  buildNode,
  buildDvtNode,
  buildImportedWarehouseSourceNode,
} from './canvasInspectorAuthoringModel.test-support';

describe('canvasInspectorAuthoringModel', () => {
  it('keeps repeated inspection of a connected physical Source clean without allocating semantics', () => {
    const node = buildImportedWarehouseSourceNode({
      connectedSourceRef: {
        schemaVersion: 'connected-source-ref.v1',
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          connectionId: 'warehouse-main',
          provider: 'postgres',
        },
        sourceObjectId: 'erp.orders',
      },
    });
    const first = createCanvasInspectorNodeDraft(node);
    const second = createCanvasInspectorNodeDraft(node);
    expect(first).toEqual(second);
    expect(hasCanvasInspectorNodeDraftChanges(node, first)).toBe(false);
    expect(hasCanvasInspectorNodeDraftChanges(node, second)).toBe(false);
    expect(readDvtTransformAuthoringAuthority(node)).toBeNull();
  });
  it('creates a semantic inspector draft from the selected canonical node', () => {
    expect(createCanvasInspectorNodeDraft(buildNode())).toEqual({
      name: 'orders_source',
      description: 'Source table',
      tags: [],
      dvt: {
        kind: 'source',
        schema: 'public',
        table: 'orders_source',
        alias: 'orders_source',
      },
    });
  });

  it('rejects blank node names', () => {
    expect(
      validateCanvasInspectorNodeDraft({
        name: '   ',
        description: '',
        tags: [],
      })
    ).toEqual({
      name: 'node_name_required',
    });
  });

  it('rejects blank required fields for a DVT source', () => {
    expect(
      validateCanvasInspectorNodeDraft({
        name: 'Orders',
        description: '',
        tags: [],
        dvt: {
          kind: 'source',
          schema: '   ',
          table: '',
          alias: ' ',
        },
      })
    ).toEqual({
      dvt: {
        schema: 'dvt_schema_required',
        table: 'dvt_table_required',
        alias: 'dvt_alias_required',
        connectionRef: 'dvt_connection_required',
      },
    });
  });

  it('tracks dirty state and applies the edited fields back into the canonical node', () => {
    const node = buildNode();
    const draft = {
      name: 'orders_source_v2',
      description: 'Renamed in inspector',
      tags: ['finance', 'critical'],
    };

    expect(hasCanvasInspectorNodeDraftChanges(node, draft)).toBe(true);
    expect(applyCanvasInspectorNodeDraft(node, draft)).toEqual({
      ...node,
      name: 'orders_source_v2',
      description: 'Renamed in inspector',
      tags: ['finance', 'critical'],
    });
  });

  it('normalizes empty descriptions back to undefined without trimming non-empty text', () => {
    expect(
      applyCanvasInspectorNodeDraft(buildNode(), {
        name: 'orders_source',
        description: '   ',
        tags: [],
      }).description
    ).toBeUndefined();
    expect(
      applyCanvasInspectorNodeDraft(buildNode(), {
        name: 'orders_source',
        description: '  Source table  ',
        tags: [],
      }).description
    ).toBe('  Source table  ');
  });

  it('preserves normalized duplicate tags so validation can reject them visibly', () => {
    const draft = {
      name: 'orders_source',
      description: 'Source table',
      tags: [' finance ', 'critical', 'finance', ''],
    };

    expect(validateCanvasInspectorNodeDraft(draft)).toEqual({ tags: 'node_tags_invalid' });
    expect(applyCanvasInspectorNodeDraft(buildNode(), draft).tags).toEqual([
      'finance',
      'critical',
      'finance',
    ]);
  });

  it('projects a submitted draft through the same canonical rules as the authoring command', () => {
    const explicitEmptyDraft = {
      name: '  Orders Model  ',
      description: '  Governed model  ',
      tags: [' mart ', 'daily', 'mart'],
      dbt: {
        packageName: '  finance  ',
        sourceName: ' Raw Orders ',
        schemaName: '  curated  ',
        tableName: ' Order Lines ',
        materialized: 'view',
        selectedSourceId: '  source.orders  ',
        projectionColumns: null,
      },
    };
    const modelNode: CanonicalNode = {
      id: 'model.orders',
      name: 'Orders Model',
      pluginId: 'dvt',
      kind: 'dvt:transform',
      role: 'transform',
      status: 'idle',
      tags: [],
    };

    expect(
      areCanvasInspectorNodeDraftsEqual(explicitEmptyDraft, {
        ...explicitEmptyDraft,
      })
    ).toBe(true);
    expect(canonicalizeCanvasInspectorNodeDraft(modelNode, explicitEmptyDraft)).toMatchObject({
      name: 'Orders Model',
      description: '  Governed model  ',
      tags: ['mart', 'daily', 'mart'],
      dbt: {
        packageName: 'finance',
        sourceName: 'raw_orders',
        schemaName: 'curated',
        tableName: 'order_lines',
        selectedSourceId: 'source.orders',
      },
    });
  });

  it('compares exact Substrait i64 values without JSON bigint serialization', () => {
    const draft = createCanvasInspectorNodeDraft(
      buildDvtNode('dvt:transform', { config: { materialized: 'view' } })
    );
    const withFetch = {
      ...draft,
      dvt: {
        kind: 'transform' as const,
        mode: 'substrait' as const,
        shape: 'projection' as const,
        materialized: 'view',
        plan: { fetch: { offset: 9_007_199_254_740_993n } },
        sidecar: {},
      },
    } as unknown as typeof draft;
    const changedFetch = {
      ...withFetch,
      dvt: {
        ...withFetch.dvt!,
        plan: { fetch: { offset: 9_007_199_254_740_994n } },
      },
    } as unknown as typeof draft;

    expect(areCanvasInspectorNodeDraftsEqual(withFetch, withFetch)).toBe(true);
    expect(areCanvasInspectorNodeDraftsEqual(withFetch, changedFetch)).toBe(false);
    expect(() =>
      hasCanvasInspectorNodeDraftChanges(
        buildDvtNode('dvt:transform', { config: { materialized: 'view' } }),
        withFetch
      )
    ).not.toThrow();
    expect(
      hasCanvasInspectorNodeDraftChanges(
        buildDvtNode('dvt:transform', { config: { materialized: 'view' } }),
        withFetch
      )
    ).toBe(true);
  });

  it('routes object-file load drafts through their plugin-owned authoring model', () => {
    const node: CanonicalNode = {
      id: 'load-orders',
      name: 'Load orders',
      pluginId: 'dvt.object-file-postgres',
      kind: 'dvt:object_file_load',
      role: 'input',
      status: 'idle',
      tags: ['authoring'],
    };
    const draft = createCanvasInspectorNodeDraft(node);

    expect(draft.objectFilePostgres).toEqual(
      expect.objectContaining({
        format: 'csv',
        columns: [expect.objectContaining({ dataType: 'text' })],
      })
    );
    expect(validateCanvasInspectorNodeDraft(draft)).toEqual({
      objectFilePostgres: expect.objectContaining({
        storageUri: 'object_file_storage_uri_invalid',
      }),
    });
  });

  it('applies the shared Canvas field policy without truncating invalid drafts', () => {
    const initial = createCanvasInspectorNodeDraft(buildNode());
    const base = {
      ...initial,
      dvt: {
        ...initial.dvt!,
        connectionRef: {
          schemaVersion: 'connection-ref.v1' as const,
          connectionId: 'warehouse-main',
          provider: 'postgres',
        },
      },
    };
    const limits = CANVAS_AUTHORING_FIELD_LIMITS_V1;
    expect(
      validateCanvasInspectorNodeDraft({ ...base, name: '😀'.repeat(limits.humanNameCodePoints) })
    ).toEqual({});
    expect(
      validateCanvasInspectorNodeDraft({
        ...base,
        name: 'invalid\0name',
      })
    ).toEqual({ name: 'node_name_invalid' });
    expect(
      validateCanvasInspectorNodeDraft({
        ...base,
        name: '😀'.repeat(limits.humanNameCodePoints + 1),
      })
    ).toEqual({ name: 'node_name_too_long' });
    expect(
      validateCanvasInspectorNodeDraft({
        ...base,
        description: 'invalid\0description',
      })
    ).toEqual({ description: 'node_description_invalid' });
    expect(
      validateCanvasInspectorNodeDraft({
        ...base,
        description: 'x'.repeat(limits.descriptionCodePoints + 1),
      })
    ).toEqual({ description: 'node_description_too_long' });
    expect(
      validateCanvasInspectorNodeDraft({
        ...base,
        tags: ['invalid\0tag'],
      })
    ).toEqual({ tags: 'node_tags_invalid' });
    expect(
      validateCanvasInspectorNodeDraft({
        ...base,
        tags: ['😀'.repeat(limits.tagCodePoints + 1)],
      })
    ).toEqual({ tags: 'node_tag_too_long' });
    expect(
      validateCanvasInspectorNodeDraft({
        ...base,
        tags: ['finance', 'finance'],
      })
    ).toEqual({ tags: 'node_tags_invalid' });
    expect(
      validateCanvasInspectorNodeDraft({
        ...base,
        tags: Array.from({ length: limits.tagsPerNode + 1 }, (_, index) => `tag_${index}`),
      })
    ).toEqual({ tags: 'node_tags_invalid' });
  });
});
