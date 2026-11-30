/** Read published producer fields from the existing canonical presentation authority. */
import type { CanonicalNode } from '../../types/canonical';
import { readWorkspaceDbtModelReference } from '@dvt/contracts';
import { projectCanvasNodePresentationTruth } from './canvasNodePresentationProjection';
import type { CanvasInputBindingEdge, CanvasPublishedInputField } from './canvasInputBindings';
import type { CanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth.contract';
import {
  canvasColumnPublicationAvailable,
  publishedCanvasFieldId,
} from './canvasPresentationColumns';
import { readCanvasModelCompositionPublication } from './canvasModelCompositionInput';

function publishedFieldRole(node: CanonicalNode): 'input' | 'transform' | null {
  if (node.kind === 'dvt:transform' && node.pluginId === 'dvt') return 'transform';
  if (node.kind === 'dvt:source' && ['dvt', 'dvt.warehouse-source'].includes(node.pluginId))
    return 'input';
  return null;
}

type PublishedInputsQuery = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanvasInputBindingEdge[];
}>;

function dbtPublishedFields(
  args: PublishedInputsQuery,
  signal?: AbortSignal
): readonly CanvasPublishedInputField[] {
  if (signal?.aborted) return [];
  const publication = readCanvasModelCompositionPublication(args.node, args.nodes, args.edges);
  if (publication == null || publication.rootPublication.rowUnavailable) return [];
  return publication.fields.flatMap((field) =>
    field.id != null && publication.publishedFieldIds.has(field.id)
      ? [{ columnId: field.id, name: field.name, type: field.dataType }]
      : []
  );
}

export async function readCanvasPublishedInputFields(
  args: PublishedInputsQuery,
  signal?: AbortSignal
): Promise<readonly CanvasPublishedInputField[]> {
  const role = publishedFieldRole(args.node);
  if (role == null) return [];
  if (role === 'transform' && readWorkspaceDbtModelReference(args.node) != null) {
    return dbtPublishedFields(args, signal);
  }
  const truth = await projectCanvasNodePresentationTruth(args, undefined, signal);
  return publishedFields(role, truth);
}

function publishedFields(
  role: 'input' | 'transform',
  truth: CanvasNodePresentationTruth
): readonly CanvasPublishedInputField[] {
  if (!canvasColumnPublicationAvailable(truth.columns)) return [];
  return truth.columns.visible.flatMap((column) => {
    const columnId = publishedCanvasFieldId(role, column);
    return column.selected === false || columnId == null
      ? []
      : [{ columnId, name: column.name, type: column.type }];
  });
}

export function projectCanvasPublishedInputFields(
  node: CanonicalNode,
  truth: CanvasNodePresentationTruth
): readonly CanvasPublishedInputField[] {
  const role = publishedFieldRole(node);
  return role == null ? [] : publishedFields(role, truth);
}
