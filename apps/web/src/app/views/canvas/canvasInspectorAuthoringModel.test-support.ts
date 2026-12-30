import {
  ExtensionLeafRelSchema,
  RelCommonSchema,
  RelSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';
import type { CanonicalNode } from '../../types/canonical';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import {
  createDvtSubstraitProjectionDraft,
  resolveDvtSubstraitProjectionSource,
} from './canvasDvtSubstraitProjection';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';

export function buildNode(): CanonicalNode {
  return {
    id: 'node_1',
    name: 'orders_source',
    description: 'Source table',
    pluginId: 'dvt',
    kind: 'dvt:source',
    role: 'input',
    status: 'idle',
    tags: [],
  };
}

export function buildDvtNode(
  kind: 'dvt:source' | 'dvt:transform' | 'dvt:sink',
  metadata?: Record<string, unknown>
): CanonicalNode {
  return {
    id: `node_${kind.replace('dvt:', '')}`,
    name: kind === 'dvt:transform' ? 'Clean orders' : 'Orders',
    pluginId: 'dvt',
    kind,
    role: kind === 'dvt:source' ? 'input' : kind === 'dvt:sink' ? 'output' : 'transform',
    status: 'idle',
    tags: ['authoring'],
    metadata,
  };
}

export function buildImportedWarehouseSourceNode(
  metadata?: Record<string, unknown>
): CanonicalNode {
  return {
    id: 'src_warehouse_prod_analytics_erp_orders',
    name: 'src_warehouse_prod_analytics_erp_orders',
    description: 'Imported source for analytics.erp.orders',
    pluginId: 'dvt.warehouse-source',
    kind: 'dvt:source',
    role: 'input',
    status: 'idle',
    tags: ['source', 'erp'],
    path: 'models/sources/src_erp.yml',
    metadata: {
      sourceName: 'warehouse_prod_analytics_erp',
      tableName: 'orders',
      database: 'analytics',
      schema: 'erp',
      columns: [{ name: 'id', type: 'number', nullable: false }],
      ...(metadata ?? {}),
    },
  };
}

export function buildUnsupportedSemanticTransform(): CanonicalNode {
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
  });
  const projectionSource = resolveDvtSubstraitProjectionSource(source);
  if (projectionSource == null) throw new Error('Expected a connected source fixture.');
  const semanticDraft = createDvtSubstraitProjectionDraft({
    source: projectionSource,
    targetNodeId: 'node_transform',
    outputs: [{ fieldId: 'output:id', name: 'id', sourceFieldName: 'id' }],
  });
  const root = semanticDraft.plan.relations[0]?.relType;
  if (root?.case !== 'root') throw new Error('Expected a canonical relation root.');
  root.value.input = create(RelSchema, {
    relType: {
      case: 'extensionLeaf',
      value: create(ExtensionLeafRelSchema, {
        common: create(RelCommonSchema, { relAnchor: 1 }),
      }),
    },
  });
  return applyDvtSubstraitSemanticDocument(
    buildDvtNode('dvt:transform'),
    encodeDvtSubstraitSemanticDocument(semanticDraft)
  );
}
