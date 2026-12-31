/** Owned concern: map a server-analyzed dbt project to canonical Canvas read models. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import type {
  CanonicalEdge,
  CanonicalEdgeRelation,
  CanonicalNode,
  CoreNodeRole,
  PluginNodeKind,
} from '../../types/canonical';

type DbtProjectedNode = DbtProjectGraphProjection['nodes'][number];

const RESOURCE_PRESENTATION: Record<
  DbtProjectedNode['resourceType'],
  Readonly<{ kind: PluginNodeKind; role: CoreNodeRole }>
> = {
  source: { kind: 'dvt:source', role: 'input' },
  model: { kind: 'dvt:transform', role: 'transform' },
  seed: { kind: 'dbt:seed', role: 'input' },
  snapshot: { kind: 'dbt:snapshot', role: 'transform' },
  test: { kind: 'dbt:test', role: 'check' },
  unit_test: { kind: 'dbt:test', role: 'check' },
  exposure: { kind: 'dbt:exposure', role: 'output' },
  metric: { kind: 'dbt:metric', role: 'output' },
};

const EDGE_RELATION: Record<
  DbtProjectGraphProjection['edges'][number]['relation'],
  CanonicalEdgeRelation
> = {
  dependency: 'lineage',
  test_target: 'validation',
  exposure: 'consumption',
  metric: 'metric',
};

function normalizeWorkspacePath(path: string): string {
  return path.replaceAll('\\', '/');
}

function previewMetadata(source: DbtProjectGraphProjection) {
  if (source.freshness !== 'fresh' || !source.capabilities.canPreview) return {};
  return {
    dbtPreviewCanvasId: source.authorityBinding.canvasId,
    dbtPreviewRevision: source.projectRevision.contentSetSha256,
  };
}

function testMetadata(node: DbtProjectedNode) {
  const test = node.testMetadata;
  if (test == null) return {};
  return {
    testMetadata: test,
    testType: test.name,
    testTarget: test.targetUniqueId,
    testTargetModel: test.targetUniqueId,
    testTargetColumn: test.columnName,
    severity: test.severity,
  };
}

function dbtModelMetadata(node: DbtProjectedNode) {
  return {
    ...(node.sourceName === undefined ? {} : { sourceName: node.sourceName }),
    ...(node.resourceType === 'source' ? { tableIdentifier: node.identifier ?? node.name } : {}),
    ...node.sourceLocation,
    ...(node.modelAlias === undefined ? {} : { modelAlias: node.modelAlias }),
    ...(node.sourceIdentity === undefined ? {} : node.sourceIdentity),
    ...(node.materialized === undefined ? {} : { materialized: node.materialized }),
    columns: node.columns.map((column) => ({
      name: column.name,
      type: column.dataType ?? 'unknown',
      ...(column.description === undefined ? {} : { description: column.description }),
    })),
  };
}

export type DbtProjectFileCanvasProjection = Readonly<{
  nodes: CanonicalNode[];
  edges: CanonicalEdge[];
  freshness: DbtProjectGraphProjection['freshness'];
  diagnostics: DbtProjectGraphProjection['diagnostics'];
  projectRevision: DbtProjectGraphProjection['projectRevision'];
}>;

function projectNode(node: DbtProjectedNode, source: DbtProjectGraphProjection): CanonicalNode {
  const { freshness } = source;
  const presentation = RESOURCE_PRESENTATION[node.resourceType];
  const hasProjectionWarning =
    freshness !== 'fresh' || node.visualEditability.status !== 'editable';

  return {
    id: node.uniqueId,
    name: node.name,
    pluginId: node.resourceType === 'source' || node.resourceType === 'model' ? 'dvt' : 'dbt',
    kind: presentation.kind,
    role: presentation.role,
    status: hasProjectionWarning ? 'warn' : 'idle',
    tags: [...node.tags],
    ...(node.description === undefined ? {} : { description: node.description }),
    ...(node.originalFilePath === undefined
      ? {}
      : { path: normalizeWorkspacePath(node.originalFilePath) }),
    metadata: {
      dbtUniqueId: node.uniqueId,
      resourceType: node.resourceType,
      ...previewMetadata(source),
      packageName: node.packageName,
      ...(node.descriptionFilePath === undefined
        ? {}
        : { descriptionFilePath: normalizeWorkspacePath(node.descriptionFilePath) }),
      ...dbtModelMetadata(node),
      visualEditability: node.visualEditability,
      ...testMetadata(node),
      authority: 'dbt-project-files',
    },
  };
}

function visibleResources(source: DbtProjectGraphProjection, modelId?: string) {
  if (modelId === undefined) return source;
  const edges = source.edges.filter(
    (edge) => edge.relation === 'dependency' && edge.targetUniqueId === modelId
  );
  const included = new Set(edges.map((edge) => edge.sourceUniqueId));
  included.add(modelId);
  return { nodes: source.nodes.filter((node) => included.has(node.uniqueId)), edges };
}

export function projectDbtProjectGraphToCanonicalCanvas(
  source: DbtProjectGraphProjection,
  modelId?: string
): DbtProjectFileCanvasProjection {
  const visible = visibleResources(source, modelId);
  return {
    nodes: visible.nodes.map((node) => projectNode(node, source)),
    edges: visible.edges.map((edge) => ({
      id: edge.id,
      sourceId: edge.sourceUniqueId,
      targetId: edge.targetUniqueId,
      relation: EDGE_RELATION[edge.relation],
      metadata: {
        dbtRelation: edge.relation,
        authority: 'dbt-project-files',
      },
    })),
    freshness: source.freshness,
    diagnostics: [...source.diagnostics],
    projectRevision: source.projectRevision,
  };
}
