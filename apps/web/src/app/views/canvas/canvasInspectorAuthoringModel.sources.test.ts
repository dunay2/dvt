import { filterProjectionInputFixture } from './canvasFilterProjection.test-support';
import { describe, expect, it } from 'vitest';
import {
  applyCanvasInspectorNodeDraft,
  createCanvasInspectorNodeDraft,
  validateCanvasInspectorNodeDraft,
} from './canvasInspectorAuthoringModel';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import {
  createDvtSubstraitProjectionDraft,
  resolveDvtSubstraitProjectionSource,
} from './canvasDvtSubstraitProjection';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import {
  buildDvtNode,
  buildImportedWarehouseSourceNode,
} from './canvasInspectorAuthoringModel.test-support';

describe('source and sink inspector authoring', () => {
  it('creates DVT source authoring metadata from existing node config', () => {
    expect(
      createCanvasInspectorNodeDraft(
        buildDvtNode('dvt:source', {
          config: {
            schema: 'analytics',
            table: 'orders',
            alias: 'raw_orders',
          },
        })
      )
    ).toEqual({
      name: 'Orders',
      description: '',
      tags: ['authoring'],
      dvt: {
        kind: 'source',
        schema: 'analytics',
        table: 'orders',
        alias: 'raw_orders',
      },
    });
  });

  it('creates DVT source authoring metadata from imported warehouse source metadata', () => {
    expect(createCanvasInspectorNodeDraft(buildImportedWarehouseSourceNode())).toEqual({
      name: 'src_warehouse_prod_analytics_erp_orders',
      description: 'Imported source for analytics.erp.orders',
      tags: ['source', 'erp'],
      dvt: {
        kind: 'source',
        schema: 'erp',
        table: 'orders',
        alias: 'warehouse_prod_analytics_erp',
      },
    });
  });

  it('applies imported warehouse source edits without changing its physical identity', () => {
    const node = buildImportedWarehouseSourceNode();
    const draft = {
      name: 'Warehouse Orders',
      description: 'Curated source',
      tags: ['source', 'finance'],
      dvt: {
        kind: 'source' as const,
        schema: 'warehouse_raw',
        table: 'orders_final',
        alias: 'orders_src',
      },
    };

    expect(applyCanvasInspectorNodeDraft(node, draft)).toEqual({
      ...node,
      name: 'Warehouse Orders',
      description: 'Curated source',
      tags: ['source', 'finance'],
      metadata: {
        ...node.metadata,
        config: {
          alias: 'orders_src',
        },
      },
    });
  });

  it('preserves historical DVT source database metadata when editing supported fields', () => {
    const node = buildDvtNode('dvt:source', {
      config: {
        owner: 'finance',
        database: 'analytics_prod',
        schema: 'raw',
        table: 'orders',
        alias: 'orders',
      },
    });
    const draft = {
      name: 'Orders source',
      description: '',
      tags: ['authoring'],
      dvt: {
        kind: 'source' as const,
        schema: 'raw',
        table: 'orders',
        alias: 'orders',
      },
    };

    expect(applyCanvasInspectorNodeDraft(node, draft)).toEqual({
      ...node,
      name: 'Orders source',
      description: undefined,
      tags: ['authoring'],
      metadata: {
        config: {
          owner: 'finance',
          database: 'analytics_prod',
          schema: 'raw',
          table: 'orders',
          alias: 'orders',
        },
      },
    });
  });

  it('applies DVT sink metadata into metadata.config without dropping existing config', () => {
    const node = buildDvtNode('dvt:sink', {
      config: {
        owner: 'finance',
      },
    });
    const draft = {
      name: 'orders_sink',
      description: '',
      tags: ['published'],
      dvt: {
        kind: 'sink' as const,
        schema: 'marts',
        table: 'fct_orders',
        materialization: 'table',
        writeMode: 'replace',
      },
    };

    expect(applyCanvasInspectorNodeDraft(node, draft)).toEqual({
      ...node,
      name: 'orders_sink',
      description: undefined,
      tags: ['published'],
      metadata: {
        config: {
          owner: 'finance',
          schema: 'marts',
          table: 'fct_orders',
          materialization: 'table',
          writeMode: 'replace',
        },
      },
    });
  });

  it('preserves historical DVT target metadata when editing supported fields', () => {
    const node = buildDvtNode('dvt:sink', {
      config: {
        owner: 'finance',
        database: 'analytics_prod',
        schema: 'marts',
        table: 'fct_orders',
        materialization: 'table',
        writeMode: 'replace',
        partitionStrategy: 'daily_by_order_date',
      },
    });
    const draft = {
      name: 'orders_sink',
      description: '',
      tags: ['published'],
      dvt: {
        kind: 'sink' as const,
        schema: 'marts',
        table: 'fct_orders',
        materialization: 'table',
        writeMode: 'replace',
      },
    };

    expect(applyCanvasInspectorNodeDraft(node, draft)).toEqual({
      ...node,
      name: 'orders_sink',
      description: undefined,
      tags: ['published'],
      metadata: {
        config: {
          owner: 'finance',
          database: 'analytics_prod',
          schema: 'marts',
          table: 'fct_orders',
          materialization: 'table',
          writeMode: 'replace',
          partitionStrategy: 'daily_by_order_date',
        },
      },
    });
  });

  it('rejects persisted legacy Source filter authority without changing physical identity', async () => {
    const source = buildImportedWarehouseSourceNode({
      connectedSourceRef: {
        schemaVersion: 'connected-source-ref.v1',
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          connectionId: 'warehouse-main',
          provider: 'postgres',
        },
        sourceObjectId: 'erp.orders',
      },
      columns: [{ name: 'customer', type: 'text', nullable: false }],
    });
    const projectionSource = resolveDvtSubstraitProjectionSource(source);

    if (projectionSource == null) {
      throw new Error('Expected an admitted legacy Source fixture.');
    }
    const base = createDvtSubstraitProjectionDraft({
      source: projectionSource,
      targetNodeId: source.id,
      outputs: [
        { fieldId: 'legacy-output:customer', name: 'customer', sourceFieldName: 'customer' },
      ],
    });
    const filtered = await filterProjectionInputFixture(base, {
      fieldId: 'legacy-output:customer',

      value: 'Ada',
    });
    const legacySource = applyDvtSubstraitSemanticDocument(
      source,
      encodeDvtSubstraitSemanticDocument(filtered)
    );

    expect(createCanvasInspectorNodeDraft(legacySource)).toMatchObject({
      name: source.name,
      semanticAuthoringIssue: 'invalid_document',
    });
    expect(legacySource.metadata?.connectedSourceRef).toEqual(source.metadata?.connectedSourceRef);
  });

  it('rejects Source and Sink PostgreSQL identifiers above 63 UTF-8 bytes', () => {
    const tooLong = 'ñ'.repeat(32);
    const source = createCanvasInspectorNodeDraft(buildDvtNode('dvt:source'));
    if (source.dvt?.kind !== 'source') throw new Error('Expected Source draft.');
    expect(
      validateCanvasInspectorNodeDraft({
        ...source,
        dvt: { ...source.dvt, alias: tooLong },
      }).dvt
    ).toMatchObject({ alias: 'dvt_identifier_too_long' });

    const sink = createCanvasInspectorNodeDraft(buildDvtNode('dvt:sink'));
    if (sink.dvt?.kind !== 'sink') throw new Error('Expected Sink draft.');
    expect(
      validateCanvasInspectorNodeDraft({
        ...sink,
        dvt: { ...sink.dvt, schema: tooLong, table: tooLong },
      }).dvt
    ).toMatchObject({
      schema: 'dvt_identifier_too_long',
      table: 'dvt_identifier_too_long',
    });
  });

  it('retains and rejects Source identifiers with exterior whitespace', () => {
    const node = buildDvtNode('dvt:source');
    const draft = createCanvasInspectorNodeDraft(node);
    if (draft.dvt?.kind !== 'source') throw new Error('Expected Source draft.');

    const invalidDraft = {
      ...draft,
      dvt: {
        ...draft.dvt,
        schema: ' Sales ',
        table: ' Orders 2026 ',
        alias: ' Order Alias ',
      },
    };

    expect(validateCanvasInspectorNodeDraft(invalidDraft).dvt).toEqual({
      schema: 'dvt_identifier_whitespace',
      table: 'dvt_identifier_whitespace',
      alias: 'dvt_identifier_whitespace',
      connectionRef: 'dvt_connection_required',
    });
    expect(invalidDraft.dvt.schema).toBe(' Sales ');
    expect(applyCanvasInspectorNodeDraft(node, invalidDraft)).toEqual(node);
  });
});
