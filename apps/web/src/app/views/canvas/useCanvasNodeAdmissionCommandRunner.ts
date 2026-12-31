/** Owned concern: serialize Canvas node-admission command effects over one local snapshot. */
import { useCallback, useRef } from 'react';
import { useNotifyCanvasPlacement } from './canvasPlacementIntent';
import type { Dispatch, SetStateAction } from 'react';

import type { Node } from '@xyflow/react';

import type { CanonicalNode } from '../../types/canonical';
import { canvasViewCopy } from './copy';
import type { CanvasDraftSession } from './canvasDraftSession';
import { canvasGraphLifecycle } from './canvasGraphLifecycle';
import { canvasDraftSessionWorkingSet } from './canvasDraftSessionWorkingSet';
import {
  resolveCanvasNodeAdmissionTransaction,
  type CanvasNodeAdmissionTransaction,
} from './canvasNodeAdmissionTransaction';

type CanvasNodeAdmissionCommandRunnerState = {
  draftSession: CanvasDraftSession;
  nodes: Node[];
};

type CanvasNodeAdmissionCommandRunnerEffects = {
  setNodes: Dispatch<SetStateAction<Node[]>>;
  setDraftSession: Dispatch<SetStateAction<CanvasDraftSession>>;
};

type CanvasNodeAdmissionCommandRunnerPolicy = {
  columnLevelLineageEnabled: boolean;
  allowsCanonicalNode: (node: CanonicalNode) => boolean;
};

type UseCanvasNodeAdmissionCommandRunnerArgs = {
  state: CanvasNodeAdmissionCommandRunnerState;
  effects: CanvasNodeAdmissionCommandRunnerEffects;
  policy: CanvasNodeAdmissionCommandRunnerPolicy;
};

type RunCanvasNodeAdmissionCommandArgs = {
  canonicalNode: CanonicalNode;
  definition?: CanonicalNode;
  position: { x: number; y: number };
  onNoop?: (reason: string) => void;
  onAdded?: (canonicalNode: CanonicalNode) => void;
};

export type RunCanvasNodeAdmissionCommand = (
  args: RunCanvasNodeAdmissionCommandArgs
) => CanvasNodeAdmissionTransaction;

export function useCanvasNodeAdmissionCommandRunner({
  state,
  effects,
  policy,
}: UseCanvasNodeAdmissionCommandRunnerArgs): RunCanvasNodeAdmissionCommand {
  const notifyPlacement = useNotifyCanvasPlacement();
  const { draftSession, nodes } = state;
  const { setDraftSession, setNodes } = effects;
  const { columnLevelLineageEnabled, allowsCanonicalNode } = policy;
  const latestNodesRef = useRef(nodes);
  const latestDraftSessionRef = useRef(draftSession);
  latestNodesRef.current = nodes;
  latestDraftSessionRef.current = draftSession;

  return useCallback<RunCanvasNodeAdmissionCommand>(
    ({ canonicalNode, definition, position, onNoop, onAdded }) => {
      if (!allowsCanonicalNode(canonicalNode)) {
        const transaction: CanvasNodeAdmissionTransaction = {
          outcome: 'noop',
          reason: canvasViewCopy.nodeKindUnavailableForCanvasMessage,
        };
        onNoop?.(transaction.reason);
        return transaction;
      }

      const registerDefinition = (session: CanvasDraftSession) =>
        definition == null
          ? session
          : canvasDraftSessionWorkingSet.updateNodeDefinition(session, definition);
      const transaction = resolveCanvasNodeAdmissionTransaction({
        canonicalNode,
        draftSession: registerDefinition(latestDraftSessionRef.current),
        existingNodes: latestNodesRef.current,
        position,
        columnLevelLineageEnabled,
      });

      switch (transaction.outcome) {
        case 'noop':
          onNoop?.(transaction.reason);
          return transaction;
        case 'added':
          latestNodesRef.current = transaction.nodes;
          latestDraftSessionRef.current = transaction.draftSession;
          setNodes(transaction.nodes);
          setDraftSession((currentDraftSession) => {
            const nextDraftSession = canvasGraphLifecycle.node.admitExplicit(
              registerDefinition(currentDraftSession),
              transaction.canonicalNode
            );
            latestDraftSessionRef.current = nextDraftSession;
            return nextDraftSession;
          });
          notifyPlacement(transaction.canonicalNode.id);
          onAdded?.(transaction.canonicalNode);
          return transaction;
      }
    },
    [allowsCanonicalNode, columnLevelLineageEnabled, notifyPlacement, setDraftSession, setNodes]
  );
}
