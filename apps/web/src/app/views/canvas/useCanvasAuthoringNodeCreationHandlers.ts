/** Owned concern: admit catalog-created authoring nodes through the draft graph lifecycle. */
import { useCallback, useRef } from 'react';
import { toast } from 'sonner';

import type {
  CanvasAuthoringNodeCreationContracts,
  CreateCanvasAuthoringNode,
} from './canvasGraphHandlerContracts';
import { buildAuthoringNodeCommand } from './canvasAuthoringNodeCommand';
import { resolveCanvasAuthoringNodeWithInputs } from './canvasAuthoringInputAdmission';
import { canvasViewCopy, formatCanvasNodeAddedMessage } from './copy';
import { useCanvasNodeAdmissionCommandRunner } from './useCanvasNodeAdmissionCommandRunner';
import type { CanvasDraftSessionCommandRunner } from './useCanvasWorkspaceDraftSession';

type UseCanvasAuthoringNodeCreationHandlersArgs = CanvasAuthoringNodeCreationContracts;

type UseCanvasAuthoringNodeCreationHandlersResult = {
  handleCreateAuthoringNode: CreateCanvasAuthoringNode;
};

export function useCanvasAuthoringNodeCreationHandlers(
  { state, effects, policy }: UseCanvasAuthoringNodeCreationHandlersArgs,
  runDraftSessionCommand: CanvasDraftSessionCommandRunner
): UseCanvasAuthoringNodeCreationHandlersResult {
  const { canonicalNodesById, nodes } = state;
  const { setInspectorNode, setNodes, setEdges, setSelectedNodes } = effects;
  const latestNodesRef = useRef(nodes);
  latestNodesRef.current = nodes;
  const runAdmission = useCanvasNodeAdmissionCommandRunner({ state, effects, policy });
  const handleCreateAuthoringNode = useCallback<CreateCanvasAuthoringNode>(
    (registration, positionOverride, seed) => {
      if (!policy.canEditEdges) {
        toast.error(canvasViewCopy.mutationUnavailableMessage);
        return;
      }

      const { canonicalNode, position } = buildAuthoringNodeCommand({
        registration,
        existingNodes: latestNodesRef.current,
        canonicalNodeIds: canonicalNodesById.keys(),
        requestedPosition: positionOverride,
        seed,
      });
      const sourceDefinitionIds = seed?.sourceDefinitionIds ?? [];
      const result =
        sourceDefinitionIds.length === 0
          ? runAdmission({ canonicalNode, position })
          : runDraftSessionCommand((draftSession) =>
              resolveCanvasAuthoringNodeWithInputs({
                policy,
                canonicalNodesById,
                sourceDefinitionIds,
                admission: {
                  canonicalNode,
                  position,
                  draftSession,
                  existingNodes: latestNodesRef.current,
                },
              })
            );
      if (result.outcome === 'rejected' || result.outcome === 'noop') {
        toast.info(result.reason);
        return;
      }
      latestNodesRef.current = result.nodes;
      if (result.outcome === 'applied') {
        setNodes(result.nodes);
        setEdges((current) => [...current, ...result.edges]);
      }
      setSelectedNodes([canonicalNode.id]);
      setInspectorNode(canonicalNode.id);
      toast.success(formatCanvasNodeAddedMessage(canonicalNode.name));
      return canonicalNode.id;
    },
    [
      canonicalNodesById,
      policy,
      runAdmission,
      runDraftSessionCommand,
      setEdges,
      setInspectorNode,
      setNodes,
      setSelectedNodes,
    ]
  );

  return { handleCreateAuthoringNode };
}
