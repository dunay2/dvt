/** Owned concern: derive and apply route-owned dbt export/round-trip metadata. */
import {
  readString,
  readProjectionColumns,
  readNodeMetadataRecord,
  normalizeMaterialized,
  readPhysicalBinding,
  firstString,
} from './canvasDbtBindingMetadata';
import { isRecord } from '../../types/canonicalGuards';
import { normalizeDbtIdentifier } from '../../plugins/dbt/dbtIdentifier';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';

import {
  dbtProperties,
  dbtModelReferenceName,
  isDbtCompatibleModel,
  isDbtCompatibleSource,
  readDbtRelations,
  admitDbtOrigin,
} from './canvasDbtRelationCatalog';
export {
  hasDbtCompatibilityMetadata,
  isDbtCompatibleModel,
  isDbtCompatibleSource,
} from './canvasDbtRelationCatalog';

export type DbtNodeAuthoringMetadata = Readonly<{
  packageName: string;
  sourceName: string;
  schemaName: string;
  tableName: string;
  database?: string;
  identifier?: string;
  alias?: string;
  modelName?: string;
  materialized: string;
  selectedSourceId: string;
  projectionColumns: readonly DbtModelProjectionColumn[] | null;
}>;

export type DbtModelProjectionColumn = Readonly<{
  name: string;
  output: boolean;
}>;

export type DbtSourceRelationshipSelection =
  | Readonly<{
      status: 'selected';
      sourceNodeId: string;
      sourceName: string;
      tableName: string;
    }>
  | Readonly<{
      status: 'blocked';
      reason: 'not_dbt_model' | 'source_required' | 'selected_source_not_connected';
    }>;

const DEFAULT_PACKAGE_NAME = 'analytics';
const DEFAULT_SCHEMA_NAME = 'raw';
type ReconcileDbtModelConnectedOriginArgs = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly Pick<CanonicalEdge, 'sourceId' | 'targetId'>[];
}>;

export function createDbtNodeAuthoringMetadata(node: CanonicalNode): DbtNodeAuthoringMetadata {
  const dbt = dbtProperties(node) ?? {};
  const config = readNodeMetadataRecord(node, 'config') ?? {};
  const metadata = node.metadata ?? {};
  const sourceName = firstString(dbt.sourceName, metadata.sourceName, config.sourceName, node.name);
  const tableName = firstString(
    config.table,
    config.tableName,
    dbt.tableName,
    config.alias,
    node.name
  );
  return {
    ...readPhysicalBinding(node.kind, dbt, metadata),
    ...(isDbtCompatibleModel(node) && typeof dbt.modelName === 'string'
      ? { modelName: dbt.modelName }
      : {}),
    packageName:
      firstString(dbt.packageName, metadata.packageName, metadata.package) ?? DEFAULT_PACKAGE_NAME,
    sourceName: normalizeDbtIdentifier(sourceName, 'source'),
    schemaName: firstString(config.schema, dbt.schemaName, metadata.schema) ?? DEFAULT_SCHEMA_NAME,
    tableName: normalizeDbtIdentifier(tableName, 'table'),
    materialized: normalizeMaterialized(
      firstString(dbt.materialized, config.materialized, metadata.materialized)
    ),
    selectedSourceId: readString(dbt.selectedSourceId) ?? '',
    projectionColumns: readProjectionColumns(dbt.projectionColumns),
  };
}

export function applyDbtNodeAuthoringMetadata(
  node: CanonicalNode,
  metadata: DbtNodeAuthoringMetadata
): CanonicalNode {
  const materialized = normalizeMaterialized(metadata.materialized);
  const modelName = metadata.modelName ?? readString(dbtProperties(node)?.modelName);
  const existingConfig = readNodeMetadataRecord(node, 'config') ?? {};
  const { sql: _existingSql, ...configWithoutSql } = existingConfig;
  const schemaName = metadata.schemaName.trim() || DEFAULT_SCHEMA_NAME;
  const tableName = normalizeDbtIdentifier(metadata.tableName, 'table');
  const { sql: _legacyTopLevelSql, ...metadataWithoutLegacyTopLevelSql } = node.metadata ?? {};

  return {
    ...node,
    metadata: {
      ...metadataWithoutLegacyTopLevelSql,
      config: {
        ...configWithoutSql,
        schema: schemaName,
        table: tableName,
        materialized,
      },
      dbt: {
        ...readPhysicalBinding(node.kind, metadata),
        ...(modelName && isDbtCompatibleModel(node) ? { modelName } : {}),
        packageName: metadata.packageName.trim() || DEFAULT_PACKAGE_NAME,
        sourceName: normalizeDbtIdentifier(metadata.sourceName, 'source'),
        schemaName,
        tableName,
        materialized,
        selectedSourceId: metadata.selectedSourceId.trim(),
        ...(metadata.projectionColumns == null
          ? {}
          : {
              projectionColumns: metadata.projectionColumns.map((column) => ({ ...column })),
            }),
      },
    },
  };
}

/** Keep the accepted dbt resource when a graph label changes. */
export function retainDbtNamesOnRename(node: CanonicalNode, name: string): CanonicalNode {
  if (node.name === name || node.metadata?.authority === 'dbt-project-files') return node;
  const dbt = dbtProperties(node);
  if (!dbt) return node;
  if (isDbtCompatibleModel(node)) {
    const modelName = dbtModelReferenceName(node);
    return { ...node, metadata: { ...node.metadata, dbt: { ...dbt, modelName } } };
  }
  if (!isDbtCompatibleSource(node)) return node;
  const { sourceName, tableName } = createDbtNodeAuthoringMetadata(node);
  return { ...node, metadata: { ...node.metadata, dbt: { ...dbt, sourceName, tableName } } };
}

function resolveDbtModelOriginSchemaName(node: CanonicalNode): string | undefined {
  const configMetadata = readNodeMetadataRecord(node, 'config');
  const dbtMetadata = readNodeMetadataRecord(node, 'dbt');
  const objectFileMetadata = readNodeMetadataRecord(node, 'objectFilePostgres');
  const objectFileTarget = isRecord(objectFileMetadata?.target)
    ? objectFileMetadata.target
    : undefined;

  return (
    readString(configMetadata?.schema) ??
    readString(dbtMetadata?.schemaName) ??
    readString(node.metadata?.schema) ??
    readString(objectFileTarget?.schema)
  );
}

export function reconcileDbtModelConnectedOrigin({
  node,
  nodes,
  edges,
}: ReconcileDbtModelConnectedOriginArgs): CanonicalNode {
  if (!isDbtCompatibleModel(node)) return node;

  const authoringMetadata = createDbtNodeAuthoringMetadata(node);
  const { selected: selectedOrigin } = readDbtRelations(
    { nodes, edges },
    node,
    authoringMetadata.selectedSourceId
  );
  if (selectedOrigin == null) return node;

  const originSchemaName = resolveDbtModelOriginSchemaName(selectedOrigin);
  const schemaName =
    authoringMetadata.schemaName === DEFAULT_SCHEMA_NAME && originSchemaName != null
      ? originSchemaName
      : authoringMetadata.schemaName;
  if (
    authoringMetadata.selectedSourceId === selectedOrigin.id &&
    authoringMetadata.schemaName === schemaName
  ) {
    return node;
  }

  return applyDbtNodeAuthoringMetadata(node, {
    ...authoringMetadata,
    schemaName,
    selectedSourceId: selectedOrigin.id,
  });
}

export function resolveDbtSourceRelationshipSelection(args: {
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
}): DbtSourceRelationshipSelection {
  if (!isDbtCompatibleModel(args.node)) {
    return {
      status: 'blocked',
      reason: 'not_dbt_model',
    };
  }

  const selectedSourceId = createDbtNodeAuthoringMetadata(args.node).selectedSourceId;
  const sourceNode = admitDbtOrigin(args, args.node, selectedSourceId);

  if (!sourceNode || !isDbtCompatibleSource(sourceNode)) {
    return {
      status: 'blocked',
      reason: selectedSourceId ? 'selected_source_not_connected' : 'source_required',
    };
  }

  const sourceMetadata = createDbtNodeAuthoringMetadata(sourceNode);
  return {
    status: 'selected',
    sourceNodeId: sourceNode.id,
    sourceName: sourceMetadata.sourceName,
    tableName: sourceMetadata.tableName,
  };
}
