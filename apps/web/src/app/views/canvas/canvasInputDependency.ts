/** Prepare the graph dependency required by a field binding. */
import type { PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasColumnMappingRejection } from './canvasColumnMappingModel';
import { prepareCanvasDbtEdgeOutput } from './canvasDbtEdgeOutput';
import { resolveCanvasDraftNodes } from './canvasDraftNodeCatalog';
import { canvasDraftSession, type CanvasDraftSession } from './canvasDraftSession';
import { resolveCanvasEdgeCreationTransaction } from './canvasEdgeAdmissionTransaction';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';

type InputDependency = Readonly<{
  draftSession: CanvasDraftSession;
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  sourceId: string;
  targetId: string;
  pluginPortMap?: PluginPortMap;
  observeOutput?: ObserveCanvasDbtOutput;
  signal?: AbortSignal;
}>;

export async function prepareCanvasInputDependency(
  args: InputDependency
): Promise<CanvasDraftSession | CanvasColumnMappingRejection> {
  const { draftSession, sourceId, targetId, pluginPortMap } = args;
  const edges = draftSession.workingSet.visibleEdges;
  const isBindingEdge = (edge: (typeof edges)[number]) =>
    edge.sourceId === sourceId && edge.targetId === targetId;
  if (edges.some(isBindingEdge))
    return (await prepareCanvasDbtEdgeOutput(args)) ?? 'dbt_output_unavailable';
  if (pluginPortMap == null) return 'source_not_connected';

  const nodes = resolveCanvasDraftNodes(draftSession, args.canonicalNodesById);
  const canonicalNodesById = new Map(args.canonicalNodesById);
  for (const node of nodes) canonicalNodesById.set(node.id, node);
  const transaction = await resolveCanvasEdgeCreationTransaction({
    ...args,
    canonicalNodesById,
    pluginPortMap,
    connection: { source: sourceId, target: targetId, sourceHandle: null, targetHandle: null },
    edges: edges.map((edge) => ({
      id: `${edge.sourceId}->${edge.targetId}`,
      source: edge.sourceId,
      target: edge.targetId,
    })),
  });
  if (transaction.outcome === 'noop')
    return transaction.rejection.code === 'dbt_output_unavailable'
      ? 'dbt_output_unavailable'
      : 'invalid_input_bindings';
  return canvasDraftSession.workingSet.replaceEdges(
    transaction.draftSession,
    transaction.draftSession.workingSet.visibleEdges.map((edge) =>
      isBindingEdge(edge) ? { ...edge, inputBindings: { version: 'v1', fields: [] } } : edge
    )
  );
}
