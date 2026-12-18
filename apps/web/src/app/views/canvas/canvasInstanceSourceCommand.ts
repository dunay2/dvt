/** Change one instance reference through the active Canvas draft. Never update the definition. */
import { inspectPostgresInstanceSource } from '@dvt/postgres-projection';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasDraftSession } from './canvasDraftSession';
import type { CanvasInspectorNodeDraftApplyResult } from './canvasInspectorAuthoring.types';

type Input = Readonly<{
  session: CanvasDraftSession;
  catalog: ReadonlyMap<string, CanonicalNode>;
  nodeId: string;
  binding: CanonicalNode['instanceSource'];
}>;

function compatibleSourceChange(
  { session, binding }: Input,
  definition: CanonicalNode,
  source: CanonicalNode | undefined
): boolean {
  if (!binding) return true;
  if (!source) return false;
  if (source.definitionId || source.sourceDefinitionId) return false;
  if (!session.workingSet.visibleNodeIds.includes(binding.nodeId)) return false;
  const review = inspectPostgresInstanceSource(definition, source, binding);
  return review.problem == null || review.problem === 'fields';
}

function instanceTarget(input: Input) {
  const { session, catalog, nodeId, binding } = input;
  const get = (id: string) => session.localNodeCatalog?.[id] ?? catalog.get(id);
  const node = get(nodeId);
  const definition = node?.definitionId ? get(node.definitionId) : undefined;
  if (node?.kind !== 'dvt:transform' || !definition) return;
  return { node, definition, source: binding ? get(binding.nodeId) : undefined };
}

function ownsInstance({ session, binding, nodeId }: Input) {
  if (!session.workingSet.visibleNodeIds.includes(nodeId)) return false;
  return binding == null || !session.workingSet.visibleEdges.some((e) => e.targetId === nodeId);
}

export function changeCanvasInstanceSource(input: Input): CanvasInspectorNodeDraftApplyResult {
  const { session, binding } = input;
  const rejected = { outcome: 'rejected', reason: 'node_unavailable' } as const;
  const target = instanceTarget(input);
  if (!target || !ownsInstance(input)) return rejected;
  const { node, definition, source } = target;
  if (!compatibleSourceChange(input, definition, source)) return rejected;
  const next = { ...node };
  if (binding) next.instanceSource = binding;
  else delete next.instanceSource;
  return {
    outcome: 'applied',
    draftSession: {
      ...session,
      localNodeCatalog: { ...session.localNodeCatalog, [node.id]: next },
    },
  };
}
