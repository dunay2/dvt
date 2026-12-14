/** Owned concern: derive and apply route-owned dbt export/round-trip metadata. */
import { normalizeDbtIdentifier } from '../../plugins/dbt/dbtIdentifier';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';

export type DbtNodeAuthoringMetadata = Readonly<{
  packageName: string;
  sourceName: string;
  schemaName: string;
  tableName: string;
  database?: string;
  identifier?: string;
  alias?: string;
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
const DEFAULT_MATERIALIZATION = 'view';
const VALID_MATERIALIZATIONS = new Set(['view', 'table', 'incremental', 'ephemeral']);

type ReconcileDbtModelConnectedOriginArgs = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly Pick<CanonicalEdge, 'sourceId' | 'targetId'>[];
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readProjectionColumns(value: unknown): readonly DbtModelProjectionColumn[] | null {
  if (!Array.isArray(value)) return null;
  const columns: DbtModelProjectionColumn[] = [];
  const names = new Set<string>();
  for (const candidate of value) {
    if (!isRecord(candidate)) return null;
    const name = readString(candidate.name);
    if (name == null || names.has(name)) return null;
    if (typeof candidate.output !== 'boolean') return null;
    names.add(name);
    columns.push({ name, output: candidate.output });
  }
  return columns;
}

function readNodeMetadataRecord(
  node: Pick<CanonicalNode, 'metadata'>,
  key: string
): Record<string, unknown> | undefined {
  const value = node.metadata?.[key];
  return isRecord(value) ? value : undefined;
}

type DbtCompatibilityNode = Pick<CanonicalNode, 'kind' | 'metadata'>;

export function hasDbtCompatibilityMetadata(node: DbtCompatibilityNode): boolean {
  return (
    readNodeMetadataRecord(node, 'dbt') != null || node.metadata?.authority === 'dbt-project-files'
  );
}

export function isDbtCompatibleSource(node: DbtCompatibilityNode): boolean {
  return node.kind === 'dvt:source' && hasDbtCompatibilityMetadata(node);
}

export function isDbtCompatibleModel(node: DbtCompatibilityNode): boolean {
  return node.kind === 'dvt:transform' && hasDbtCompatibilityMetadata(node);
}

function normalizeMaterialized(value: string | undefined): string {
  const normalized = normalizeDbtIdentifier(value, DEFAULT_MATERIALIZATION);
  return VALID_MATERIALIZATIONS.has(normalized) ? normalized : DEFAULT_MATERIALIZATION;
}

// An empty authored string clears an imported binding. Only an absent field inherits it.
function bindingValue(authored: unknown, imported: unknown): string | undefined {
  return typeof authored === 'string' ? authored.trim() : readString(imported);
}

function readPhysicalBinding(
  kind: string,
  dbt: Record<string, unknown> | undefined,
  imported?: CanonicalNode['metadata']
): Pick<DbtNodeAuthoringMetadata, 'alias' | 'database' | 'identifier'> {
  if (kind === 'dvt:transform') {
    const alias = bindingValue(dbt?.alias, imported?.modelAlias);
    return alias === undefined ? {} : { alias };
  }
  const database = bindingValue(dbt?.database, imported?.database);
  const identifier = bindingValue(dbt?.identifier, imported?.tableIdentifier);
  return {
    ...(database === undefined ? {} : { database }),
    ...(identifier === undefined ? {} : { identifier }),
  };
}

function firstString(...candidates: unknown[]): string | undefined {
  return candidates.map(readString).find((value) => value !== undefined);
}

export function createDbtNodeAuthoringMetadata(node: CanonicalNode): DbtNodeAuthoringMetadata {
  const dbt = readNodeMetadataRecord(node, 'dbt') ?? {};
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

function isCompatibleDbtModelOrigin(node: CanonicalNode): boolean {
  return (
    isDbtCompatibleSource(node) ||
    isDbtCompatibleModel(node) ||
    (node.pluginId === 'dvt.warehouse-source' && node.kind === 'dvt:source') ||
    (node.pluginId === 'dvt.object-file-postgres' && node.kind === 'dvt:object_file_load')
  );
}

export function resolveDbtModelConnectedOrigin(
  compatibleOrigins: readonly CanonicalNode[],
  selectedSourceId: string
): CanonicalNode | undefined {
  const normalizedSelectedSourceId = selectedSourceId.trim();
  return (
    compatibleOrigins.find((candidate) => candidate.id === normalizedSelectedSourceId) ??
    (compatibleOrigins.length === 1 ? compatibleOrigins[0] : undefined)
  );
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

  const nodeById = new Map(nodes.map((candidate) => [candidate.id, candidate]));
  const connectedOrigins = edges
    .filter((edge) => edge.targetId === node.id)
    .map((edge) => nodeById.get(edge.sourceId))
    .filter((candidate): candidate is CanonicalNode =>
      candidate == null ? false : isCompatibleDbtModelOrigin(candidate)
    );
  const authoringMetadata = createDbtNodeAuthoringMetadata(node);
  const selectedOrigin = resolveDbtModelConnectedOrigin(
    connectedOrigins,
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

function findConnectedSourceNode(args: {
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  selectedSourceId: string;
}): CanonicalNode | null {
  const connectedSourceIds = new Set(
    args.edges.filter((edge) => edge.targetId === args.node.id).map((edge) => edge.sourceId)
  );

  if (args.selectedSourceId.length > 0 && !connectedSourceIds.has(args.selectedSourceId)) {
    return null;
  }

  const sourceId =
    args.selectedSourceId ||
    [...connectedSourceIds].find((nodeId) => {
      const candidate = args.nodes.find((node) => node.id === nodeId);
      return candidate != null && isDbtCompatibleSource(candidate);
    }) ||
    '';

  return (
    args.nodes.find(
      (candidate) =>
        candidate.id === sourceId &&
        isDbtCompatibleSource(candidate) &&
        connectedSourceIds.has(candidate.id)
    ) ?? null
  );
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
  const sourceNode = findConnectedSourceNode({
    ...args,
    selectedSourceId,
  });

  if (!sourceNode) {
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
