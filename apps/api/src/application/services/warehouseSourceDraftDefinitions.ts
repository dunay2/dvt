/** Resolve scoped source definitions and update their metadata without changing placements. */
import {
  ConnectedSourceRefSchema,
  WORKSPACE_GRAPH_AUTHORING_NODE_ROLE,
  WORKSPACE_GRAPH_AUTHORING_NODE_STATUS,
  WorkspaceGraphAuthoringDraftSchema,
  workspaceNodeDefinitionId,
  type ConnectedSourceRef,
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { jcsCanonicalize, randomUuidV7 } from '@dvt/crypto';

import { WarehouseSourceImportDraftConflictError } from '../ports/warehouseSourceImport.js';

import type { WarehouseSourceImportCommandContext } from './warehouseSourceImportPlan.js';
import {
  buildCanonicalSourceName,
  buildWarehouseSourceYamlPath,
  sourceObjectIdentity,
  type WarehouseSourceYamlBinding,
} from './warehouseSourceYaml.js';

type SourceObject = WarehouseSourceImportCommandContext['sourceObjects'][number];

export class WarehouseSourceImportCanvasNotFoundError extends Error {
  public constructor(readonly canvasId: string) {
    super(`Warehouse Source Import target Canvas was not found: ${canvasId}`);
    this.name = 'WarehouseSourceImportCanvasNotFoundError';
  }
}

function connectedSource(
  context: WarehouseSourceImportCommandContext,
  object: SourceObject
): ConnectedSourceRef {
  return {
    schemaVersion: 'connected-source-ref.v1',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: object.connectionId,
      provider: context.connection.type,
    },
    sourceObjectId: object.objectId,
  };
}

function requireBinding(node: WorkspaceGraphAuthoringNode): string {
  const ref = ConnectedSourceRefSchema.safeParse(node.metadata?.connectedSourceRef);
  if (!ref.success || node.metadata?.sourceObjectId !== undefined)
    throw new WarehouseSourceImportDraftConflictError();
  return jcsCanonicalize(ref.data);
}

function indexSourceBindings(
  nodes: readonly WorkspaceGraphAuthoringNode[]
): ReadonlyMap<string, string> {
  const idsByBinding = new Map<string, string>();
  for (const node of nodes) {
    if (node.pluginId !== 'dvt.warehouse-source') continue;
    if (workspaceNodeDefinitionId(node) != null) continue;
    const binding = requireBinding(node);
    if (idsByBinding.has(binding)) throw new WarehouseSourceImportDraftConflictError();
    idsByBinding.set(binding, node.id);
  }
  return idsByBinding;
}

export function requireSourceImportCanvas(draft: WorkspaceGraphAuthoringDraft, canvasId: string) {
  const target = readTargetCanvas(draft, canvasId);
  if (target == null) throw new WarehouseSourceImportCanvasNotFoundError(canvasId);
  return { target, idsByBinding: indexSourceBindings(target.nodes) };
}

export function readPersistedSourceIds(
  draft: WorkspaceGraphAuthoringDraft,
  context: WarehouseSourceImportCommandContext
): readonly string[] {
  const target = readTargetCanvas(draft, context.canvasId);
  if (target == null) throw new WarehouseSourceImportDraftConflictError();
  const idsByBinding = indexSourceBindings(target.nodes);
  return context.sourceObjects.map((object) => {
    const id = idsByBinding.get(jcsCanonicalize(connectedSource(context, object)));
    if (id == null) throw new WarehouseSourceImportDraftConflictError();
    return id;
  });
}

function resolveSelectedSource(
  context: WarehouseSourceImportCommandContext,
  sourceObject: SourceObject,
  bindings: ReadonlyMap<string, WarehouseSourceYamlBinding>,
  definition: WorkspaceGraphAuthoringNode | undefined
): WorkspaceGraphAuthoringNode {
  if (definition != null) {
    return context.includeColumns
      ? completeImportedSourceColumns(definition, sourceObject)
      : definition;
  }
  const id = `dvt_src_${randomUuidV7()}`;
  return toSourceNode(id, context, sourceObject, bindings.get(sourceObjectIdentity(sourceObject)));
}

export function bindImportedSourceDefinitions({
  draft,
  context,
  bindings,
  definitions,
}: Readonly<{
  draft: WorkspaceGraphAuthoringDraft;
  context: WarehouseSourceImportCommandContext;
  bindings: ReadonlyMap<string, WarehouseSourceYamlBinding>;
  definitions: ReturnType<typeof requireSourceImportCanvas>;
}>) {
  const { target, idsByBinding } = definitions;
  const nodes = new Map(target.nodes.map((node) => [node.id, node]));
  const selectedNodeIds = context.sourceObjects.map((object) => {
    const previousId = idsByBinding.get(jcsCanonicalize(connectedSource(context, object))) ?? '';
    const existing = nodes.get(previousId);
    const node = resolveSelectedSource(context, object, bindings, existing);
    if (node.id !== previousId && nodes.has(node.id))
      throw new WarehouseSourceImportDraftConflictError();
    nodes.set(node.id, node);
    return node.id;
  });
  const nextTarget = { ...target, nodes: [...nodes.values()] };
  return {
    draft: WorkspaceGraphAuthoringDraftSchema.parse({
      ...draft,
      ...(draft.activeCanvasId === context.canvasId ? nextTarget : {}),
      canvases: draft.canvases?.map((canvas) =>
        canvas.canvas.id === context.canvasId ? nextTarget : canvas
      ),
    }),
    selectedNodeIds,
  };
}
function completeImportedSourceColumns(
  node: WorkspaceGraphAuthoringNode,
  source: SourceObject
): WorkspaceGraphAuthoringNode {
  if (node.metadata?.columns != null) return node;
  return {
    ...node,
    metadata: {
      ...node.metadata,
      columns: source.columns,
      constraints: source.constraints,
    },
  };
}

function toSourceNode(
  nodeId: string,
  context: WarehouseSourceImportCommandContext,
  sourceObject: SourceObject,
  sourceYamlBinding: WarehouseSourceYamlBinding | undefined
): WorkspaceGraphAuthoringNode {
  const schema = sourceObject.locator.schema.toLowerCase();
  const tableName = sourceYamlBinding?.tableName ?? sourceObject.locator.name.toLowerCase();
  const sourceName = sourceYamlBinding?.sourceName ?? buildCanonicalSourceName(sourceObject);

  return {
    id: nodeId,
    name: sourceObject.displayName,
    pluginId: 'dvt.warehouse-source',
    kind: 'dvt:source',
    role: WORKSPACE_GRAPH_AUTHORING_NODE_ROLE.input,
    status: WORKSPACE_GRAPH_AUTHORING_NODE_STATUS.idle,
    tags: ['source', schema],
    path:
      sourceYamlBinding?.path ??
      buildWarehouseSourceYamlPath(sourceObject, context.groupingStrategy),
    description: `Imported source for ${sourceObject.locator.catalog}.${sourceObject.locator.schema}.${sourceObject.locator.name}`,
    metadata: {
      connectedSourceRef: ConnectedSourceRefSchema.parse(connectedSource(context, sourceObject)),
      sourceName,
      tableName,
      tableIdentifier: sourceObject.locator.name,
      connectionName: context.connection.name,
      ...(context.databaseUser === undefined ? {} : { databaseUser: context.databaseUser }),
      database: sourceObject.locator.catalog,
      schema: sourceObject.locator.schema,
      relationType: sourceObject.locator.relationType,
      sourceMetricEvidence: sourceObject.metricEvidence,
      ...(sourceObject.comment === undefined ? {} : { sourceComment: sourceObject.comment }),
      columns: context.includeColumns ? sourceObject.columns : undefined,
      constraints: context.includeColumns ? sourceObject.constraints : undefined,
    },
  };
}

function readTargetCanvas(draft: WorkspaceGraphAuthoringDraft, canvasId: string) {
  const target = draft.canvases?.find((workspace) => workspace.canvas.id === canvasId);
  if (target) return target;
  if (draft.canvas.id === canvasId) {
    return {
      canvas: draft.canvas,
      nodeIds: draft.nodeIds,
      nodePositions: draft.nodePositions,
      nodes: draft.nodes,
      edges: draft.edges,
    };
  }
  return undefined;
}
