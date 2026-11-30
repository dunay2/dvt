/** Column lineage consumes the same resolved field facts as the cards. */
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasNodePresentationColumn } from '../../components/canvas/canvasNodePresentationTruth.contract';
import { canvasColumnPublicationAvailable } from './canvasPresentationColumns';
import { canAuthorCanvasColumnMappings } from './canvasColumnProjectionAuthority';
import { canvasInputBindingIsConsumed } from './canvasInputBindingUsage';
import {
  buildCanvasColumnLineageEdge,
  type CanvasColumnLineageEdge,
} from './canvasColumnLineageEdgeModel';
import { canvasLineageEndpoints, type CanvasLineageSurface } from './canvasColumnLineageEndpoints';
import type { CanvasInputBinding } from './canvasInputBindings';

type FindEndpoint = ReturnType<typeof canvasLineageEndpoints>;

type Field = CanvasNodePresentationColumn;
type FieldPath = Readonly<{ field: Field; root: Field; path: string }>;

function* leafFields(roots: readonly Field[]): Generator<FieldPath> {
  const pending = roots.map((field) => ({ field, root: field, path: field.name })).reverse();
  while (pending.length > 0) {
    const entry = pending.pop()!;
    if (entry.field.children == null) {
      yield entry;
      continue;
    }
    const children = entry.field.children.map((field) => ({
      field,
      root: entry.root,
      path: entry.path + '.' + field.name,
    }));
    pending.push(...children.reverse());
  }
}

function canRemoveDeclaredFields(node: CanonicalNode, fields: readonly Field[]): boolean {
  return (
    canAuthorCanvasColumnMappings(node) &&
    fields.every((column) => column.sources?.length === 1 && column.children == null)
  );
}

function declaredEdges(
  node: CanonicalNode,
  fields: readonly Field[],
  resolve: FindEndpoint
): CanvasColumnLineageEdge[] {
  const edges: CanvasColumnLineageEdge[] = [];
  const removable = canRemoveDeclaredFields(node, fields);
  for (const { field, root, path } of leafFields(fields)) {
    if (field.reference == null || root.reference == null) continue;
    for (const source of field.sources ?? []) {
      const endpoint = resolve(source.nodeId, node.id, source.fieldId, source.name);
      if (endpoint == null) continue;
      edges.push(
        buildCanvasColumnLineageEdge({
          sourceNodeId: source.nodeId,
          sourceFieldId: source.fieldId,
          sourceColumnName: endpoint.column.name,
          sourceHandleColumnId: endpoint.column.reference ?? endpoint.column.name,
          targetNodeId: node.id,
          outputId: field.reference,
          targetColumnName: path,
          targetHandleColumnId: root.reference,
          terminal: false,
          removable: removable && root === field,
        })
      );
    }
  }
  return edges;
}

export function projectCanvasColumnLineage(
  surface: CanvasLineageSurface
): CanvasColumnLineageEdge[] {
  const resolve = canvasLineageEndpoints(surface);
  return surface.nodes.flatMap((node) => {
    if (!surface.expandedNodeIds.has(node.id)) return [];
    const truth = surface.presentations.get(node.id);
    if (truth == null) return [];
    if (truth.inputBindings != null) {
      if (surface.columnViews != null && surface.columnViews.get(node.id) !== 'input') return [];
      return boundInputEdges(node, truth.inputBindings, resolve);
    }
    if (!canvasColumnPublicationAvailable(truth.columns)) return [];
    return declaredEdges(node, truth.columns.declared, resolve);
  });
}

function boundInputEdges(
  node: CanonicalNode,
  inputs: readonly CanvasInputBinding[],
  resolve: FindEndpoint
): CanvasColumnLineageEdge[] {
  const slots = new Map<string, number>();
  for (const input of inputs) slots.set(input.inputId, (slots.get(input.inputId) ?? 0) + 1);
  return inputs.flatMap((input) => {
    if (input.state !== 'available' || slots.get(input.inputId) !== 1) return [];
    const endpoint = resolve(input.source.nodeId, node.id, input.source.columnId);
    if (endpoint == null) return [];
    return [
      buildCanvasColumnLineageEdge({
        sourceNodeId: endpoint.node.id,
        sourceFieldId: input.source.columnId,
        sourceColumnName: endpoint.column.name,
        sourceHandleColumnId: endpoint.column.reference ?? endpoint.column.name,
        targetNodeId: node.id,
        outputId: input.inputId,
        targetColumnName: input.name,
        targetHandleColumnId: input.inputId,
        terminal: false,
        removable: !canvasInputBindingIsConsumed(input, node, endpoint.node),
      }),
    ];
  });
}
