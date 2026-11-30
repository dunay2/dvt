/** Resolve graph field identities against the ports published by each disclosed occurrence. */
import type {
  CanvasNodePresentationColumn,
  CanvasNodePresentationTruth,
} from '../../components/canvas/canvasNodePresentationTruth.contract';
import type { CanonicalNode, CoreNodeRole } from '../../types/canonical';
import { selectGraphNodeCardColumns } from './canvasGraphNodeColumnProjection';
import {
  canvasColumnPublicationAvailable,
  publishedCanvasFieldId,
} from './canvasPresentationColumns';

export type CanvasLineageSurface = Readonly<{
  nodes: readonly CanonicalNode[];
  edges: readonly Readonly<{ sourceId: string; targetId: string }>[];
  expandedNodeIds: ReadonlySet<string>;
  presentations: ReadonlyMap<string, CanvasNodePresentationTruth>;
  columnViews?: ReadonlyMap<string, 'input' | 'output'>;
}>;

function publishedColumns(node: CanonicalNode, surface: CanvasLineageSurface) {
  const truth = surface.presentations.get(node.id);
  if (truth == null || !surface.expandedNodeIds.has(node.id)) return [];
  if (!canvasColumnPublicationAvailable(truth.columns)) return [];
  if (truth.inputBindings != null && surface.columnViews?.get(node.id) === 'input') return [];
  return selectGraphNodeCardColumns(truth).filter((column) => column.selected !== false);
}

function ambiguousHandles(columns: readonly CanvasNodePresentationColumn[]): Set<string> {
  const handles = new Set<string>();
  const repeated = new Set<string>();
  for (const column of columns) {
    const handle = column.reference ?? column.name;
    if (handles.has(handle)) repeated.add(handle);
    handles.add(handle);
  }
  return repeated;
}

type ProducerEndpoint = Readonly<{ node: CanonicalNode; column: CanvasNodePresentationColumn }>;
export function canvasLineageEndpoints(surface: CanvasLineageSurface) {
  const fields = new Map<
    string,
    { role: CoreNodeRole; columns: Map<string, ProducerEndpoint | null> }
  >();
  for (const node of surface.nodes) {
    const byId = new Map<string, ProducerEndpoint | null>();
    const columns = publishedColumns(node, surface);
    const repeated = ambiguousHandles(columns);
    for (const column of columns) {
      const id = publishedCanvasFieldId(node.role, column) ?? column.name;
      byId.set(
        id,
        byId.has(id) || repeated.has(column.reference ?? column.name) ? null : { node, column }
      );
    }
    fields.set(node.id, { role: node.role, columns: byId });
  }
  const dependencies = new Set(
    surface.edges.map((edge) => JSON.stringify([edge.sourceId, edge.targetId]))
  );
  return (sourceId: string, targetId: string, fieldId: string, physicalName = fieldId) => {
    if (!dependencies.has(JSON.stringify([sourceId, targetId]))) return null;
    const source = fields.get(sourceId);
    if (!source) return null;
    return source.columns.get(source.role === 'input' ? physicalName : fieldId) ?? null;
  };
}
