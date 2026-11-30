/** Adapt non-semantic plugin metadata without interpreting Substrait. */
import { buildCanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth';
import {
  needsCanvasInputReconnection,
  type CanvasNodePresentationTruth,
} from '../../components/canvas/canvasNodePresentationTruth.contract';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasInputBindingEdge } from './canvasInputBindings';
import { createDbtModelArtifactProjector } from './canvasDbtModelArtifactProjection';
import {
  isObjectFilePostgresNode,
  resolveObjectFilePostgresAuthoringMetadata,
} from './objectFilePostgresAuthoringModel';
import { canvasColumnTruth } from './canvasPresentationColumns';

export type CanvasPresentationQuery = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanvasInputBindingEdge[];
}>;

export function canvasNodePresentationBase(
  args: CanvasPresentationQuery
): CanvasNodePresentationTruth {
  const artifact = createDbtModelArtifactProjector({ nodes: args.nodes, edges: args.edges })({
    modelNode: args.node,
  });
  const metadata = isObjectFilePostgresNode(args.node)
    ? resolveObjectFilePostgresAuthoringMetadata(args.node)
    : null;
  const node =
    metadata == null
      ? args.node
      : {
          ...args.node,
          metadata: {
            ...args.node.metadata,
            columns: metadata.columns.map((column) => ({
              name: column.targetColumn,
              type: column.dataType,
              nullable: column.nullable,
            })),
          },
        };
  return buildCanvasNodePresentationTruth({
    ...args,
    node,
    generatedCodeIsAuthoritative: false,
    ...(artifact.ok ? { generatedCode: artifact.artifact } : {}),
  });
}

export function pendingCanvasNodePresentation(
  args: CanvasPresentationQuery,
  previous?: CanvasNodePresentationTruth
): CanvasNodePresentationTruth {
  const base = canvasNodePresentationBase(args);
  const columns =
    previous?.columns.state === 'ready' ? previous.columns : canvasColumnTruth([], []);
  return {
    ...base,
    columns: { ...columns, state: 'pending' },
    ...(needsCanvasInputReconnection(previous?.relationalComposition) && {
      recheckingModelInputs: true,
    }),
  };
}
