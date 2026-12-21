/** Owned concern: project one provenance-preserving DBT model artifact from canonical graph state. */

import { buildCanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth';
import { dbtModelSqlPath } from '../../plugins/dbt/dbtIdentifier';
import {
  indexDbtOrigins,
  dbtModelReferenceName,
  isValidDbtModelName,
} from './canvasDbtRelationCatalog';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  createDbtNodeAuthoringMetadata,
  isDbtCompatibleModel,
  type DbtNodeAuthoringMetadata,
} from './canvasDbtAuthoringModel';
import {
  resolveDbtModelProjectionColumns,
  validateDbtModelProjectionColumns,
} from './canvasDbtModelColumnAuthoring';
import {
  projectSourceOrigin,
  type DbtModelArtifactSource,
  type DbtModelOriginProjection,
} from './canvasDbtArtifactSource';
export type { DbtModelArtifactSource } from './canvasDbtArtifactSource';
import { quoteSqlIdentifier } from './canvasSqlIdentifier';

export type DbtModelArtifactProjection = Readonly<{
  modelNodeId: string;
  name: string;
  path: string;
  language: 'sql';
  materialized: string;
  provenance: 'generated';
  outputColumns: readonly string[];
  body: string;
  content: string;
  origin: Readonly<{
    nodeId: string;
    sql: string;
  }>;
  source?: DbtModelArtifactSource;
}>;

export type DbtModelArtifactProjectionResult =
  | Readonly<{
      ok: true;
      artifact: DbtModelArtifactProjection;
    }>
  | Readonly<{
      ok: false;
      reason:
        | 'not_dbt_model'
        | 'origin_required'
        | 'origin_metadata_unavailable'
        | 'origin_columns_unavailable'
        | 'projection_columns_invalid';
      message: string;
    }>;

type ProjectDbtModelArtifactArgs = Readonly<{
  modelNode: CanonicalNode;
  originFor: ReturnType<typeof indexDbtOrigins>;
  nodes: readonly CanonicalNode[];
  edges: readonly Pick<CanonicalEdge, 'sourceId' | 'targetId'>[];
  authoringMetadata?: DbtNodeAuthoringMetadata;
}>;

type CompletedModelProjections = Map<
  CanonicalNode,
  Extract<DbtModelArtifactProjectionResult, { ok: true }>
>;

type OriginResult = DbtModelOriginProjection | DbtModelArtifactProjectionResult;

function resolveOriginProjection(
  args: ProjectDbtModelArtifactArgs,
  metadata: DbtNodeAuthoringMetadata,
  ancestorModelIds: ReadonlySet<string>,
  completed: CompletedModelProjections
): DbtModelOriginProjection | DbtModelArtifactProjectionResult {
  const { selected: origin } = args.originFor(args.modelNode, metadata.selectedSourceId);
  if (origin == null) {
    return {
      ok: false,
      reason: 'origin_required',
      message: `DBT model "${args.modelNode.name}" must select a connected source or model origin.`,
    };
  }

  if (isDbtCompatibleModel(origin))
    return projectUpstreamModel(origin, args, ancestorModelIds, completed);
  const projection = projectSourceOrigin(origin);
  if ('ok' in projection || projection.columnNames.length) return projection;
  const { nodes, edges } = args;
  return {
    ...projection,
    columnNames: buildCanvasNodePresentationTruth({
      node: origin,
      nodes,
      edges,
    }).columns.visible.map((column) => column.name),
  };
}

function projectUpstreamModel(
  origin: CanonicalNode,
  args: ProjectDbtModelArtifactArgs,
  ancestorModelIds: ReadonlySet<string>,
  completed: CompletedModelProjections
): OriginResult {
  const originMetadata = createDbtNodeAuthoringMetadata(origin);
  const authoredOriginColumns = buildCanvasNodePresentationTruth({
    node: origin,
    nodes: [origin],
    edges: [],
  }).columns.declared.map((column) => column.name);
  if (!authoredOriginColumns.length) {
    const upstream = projectDbtModelArtifactInternal(
      { modelNode: origin, nodes: args.nodes, edges: args.edges, originFor: args.originFor },
      ancestorModelIds,
      completed
    );
    if (!upstream.ok) return upstream;
    return modelReference(origin, upstream.artifact.outputColumns);
  }
  const columns = originMetadata.projectionColumns;
  if (validateDbtModelProjectionColumns(columns, authoredOriginColumns) != null) {
    return {
      ok: false,
      reason: 'projection_columns_invalid',
      message: `DBT model "${origin.name}" has an invalid generated-column projection.`,
    };
  }
  return modelReference(
    origin,
    resolveDbtModelProjectionColumns(columns, authoredOriginColumns)
      .filter((column) => column.output)
      .map((column) => column.name)
  );
}

function modelReference(origin: CanonicalNode, columnNames: readonly string[]): OriginResult {
  if (columnNames.length === 0) {
    return {
      ok: false,
      reason: 'origin_columns_unavailable',
      message: `DBT model origin "${origin.name}" does not expose canonical output columns.`,
    };
  }

  return {
    nodeId: origin.id,
    nodeName: origin.name,
    sql: `{{ ref('${dbtModelReferenceName(origin)}') }}`,
    columnNames,
  };
}

function buildGeneratedBody(origin: DbtModelOriginProjection): string {
  const selection = origin.columnNames.map((columnName, index) => {
    const quotedColumn = quoteSqlIdentifier(columnName);
    const separator = index === origin.columnNames.length - 1 ? '' : ',';
    return `  origin.${quotedColumn} as ${quotedColumn}${separator}`;
  });
  return ['select', ...selection, `from ${origin.sql} as origin`].join('\n');
}

function buildArtifactContent(metadata: DbtNodeAuthoringMetadata, body: string): string {
  const alias = metadata.alias ? ", alias='" + metadata.alias + "'" : '';
  return [`{{ config(materialized='${metadata.materialized}'${alias}) }}`, '', body, ''].join('\n');
}

function checkModelSettings(
  metadata: DbtNodeAuthoringMetadata
): Extract<DbtModelArtifactProjectionResult, { ok: false }> | null {
  if (!isValidDbtModelName(metadata.modelName))
    return { ok: false, reason: 'origin_metadata_unavailable', message: 'Invalid dbt model name.' };
  if (metadata.alias && !/^[a-zA-Z_][a-zA-Z0-9_-]*$/u.test(metadata.alias))
    return {
      ok: false,
      reason: 'origin_metadata_unavailable',
      message: 'Invalid dbt model alias.',
    };
  return null;
}

function projectDbtModelArtifactInternal(
  args: ProjectDbtModelArtifactArgs,
  ancestorModelIds: ReadonlySet<string>,
  completed: CompletedModelProjections
): DbtModelArtifactProjectionResult {
  if (!isDbtCompatibleModel(args.modelNode)) {
    return {
      ok: false,
      reason: 'not_dbt_model',
      message: `Node "${args.modelNode.name}" is not a DBT model.`,
    };
  }
  if (ancestorModelIds.has(args.modelNode.id)) {
    return {
      ok: false,
      reason: 'origin_required',
      message: `DBT model "${args.modelNode.name}" cannot use a cyclic model origin.`,
    };
  }
  const existing = completed.get(args.modelNode);
  if (existing != null) return existing;

  const metadata = args.authoringMetadata ?? createDbtNodeAuthoringMetadata(args.modelNode);
  const rejected = checkModelSettings(metadata);
  if (rejected) return rejected;
  const nextAncestorModelIds = new Set(ancestorModelIds);
  nextAncestorModelIds.add(args.modelNode.id);
  const origin = resolveOriginProjection(args, metadata, nextAncestorModelIds, completed);
  if ('ok' in origin) {
    return origin;
  }

  const result = generateModel(args.modelNode, metadata, origin);
  if (result.ok) completed.set(args.modelNode, result);
  return result;
}

function generateModel(
  modelNode: CanonicalNode,
  metadata: DbtNodeAuthoringMetadata,
  origin: DbtModelOriginProjection
): DbtModelArtifactProjectionResult {
  if (origin.columnNames.length === 0) {
    return {
      ok: false,
      reason: 'origin_columns_unavailable',
      message: `DBT model origin "${origin.nodeName}" does not expose canonical columns.`,
    };
  }
  const projectionRejection = validateDbtModelProjectionColumns(
    metadata.projectionColumns,
    origin.columnNames
  );
  if (projectionRejection != null) {
    return {
      ok: false,
      reason: 'projection_columns_invalid',
      message: `DBT model "${modelNode.name}" has an invalid generated-column projection.`,
    };
  }
  const generatedColumnNames = resolveDbtModelProjectionColumns(
    metadata.projectionColumns,
    origin.columnNames
  )
    .filter((column) => column.output)
    .map((column) => column.name);
  const body = buildGeneratedBody({ ...origin, columnNames: generatedColumnNames });
  const name = metadata.modelName ?? dbtModelReferenceName(modelNode);

  const result: Extract<DbtModelArtifactProjectionResult, { ok: true }> = {
    ok: true,
    artifact: {
      modelNodeId: modelNode.id,
      name,
      path: dbtModelSqlPath(name),
      language: 'sql',
      materialized: metadata.materialized,
      provenance: 'generated',
      outputColumns: generatedColumnNames,
      body,
      content: buildArtifactContent(metadata, body),
      origin: {
        nodeId: origin.nodeId,
        sql: origin.sql,
      },
      ...(origin.source == null ? {} : { source: origin.source }),
    },
  };
  return result;
}

export function createDbtModelArtifactProjector(
  graph: Pick<ProjectDbtModelArtifactArgs, 'nodes' | 'edges'>
): (
  query: Pick<ProjectDbtModelArtifactArgs, 'modelNode' | 'authoringMetadata'>
) => DbtModelArtifactProjectionResult {
  const completed: CompletedModelProjections = new Map();
  const originFor = indexDbtOrigins(graph);
  return (query) =>
    projectDbtModelArtifactInternal(
      { ...graph, ...query, originFor },
      new Set(),
      query.authoringMetadata == null && graph.nodes.includes(query.modelNode)
        ? completed
        : new Map()
    );
}
