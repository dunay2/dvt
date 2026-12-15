/** Owned concern: expose route-owned Inspector mutation commands over the Canvas draft aggregate. */
import { useCallback, useMemo, useRef } from 'react';
import { jcsCanonicalize } from '@dvt/crypto';

import {
  applyCanvasInspectorNodeDraftToSession,
  applyCanvasInspectorNodeDraftWithInputsToSession,
} from './canvasInspectorAuthoringCommand';
import { changeCanvasInstanceSource } from './canvasInstanceSourceCommand';
import { createCanvasInspectorNodeDraft } from './canvasInspectorAuthoringModel';
import { isCanvasModelIconAllowed, type CanvasModelIconPreference } from './canvasModelIdentity';
import {
  canConfigureNativeMaterialization,
  withDvtTransformMaterialization,
} from './canvasDvtMaterializationPolicy';
import type {
  CanvasInspectorNodeDraft,
  CanvasInspectorNodeDraftApplyResult,
  CanvasInspectorNodeDraftInputChanges,
  CanvasApplyNodeDraft,
} from './canvasInspectorAuthoring.types';
import type { CanonicalNode } from '../../types/canonical';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { resolveCanvasDraftNodes } from './canvasDraftNodeCatalog';
import type { CanvasDraftSessionCommandRunner } from './useCanvasWorkspaceDraftSession';
import { useCanvasColumnDraftCommand } from './useCanvasColumnDraftCommand';
import { getPluginPortMap } from '../../plugins/registry';
import { useCanvasDbtOutputObserver } from './useCanvasDbtOutputObserver';
import type { CanvasDraftSession } from './canvasDraftSession';

type UseCanvasInspectorCommandsArgs = {
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  inspectorNode: CanonicalNode | null;
  runDraftSessionCommand: CanvasDraftSessionCommandRunner;
  workspaceScope: WorkspaceScope;
  canEditNode?: boolean;
};

function ownsInspectorCommand(
  authority: Readonly<{ canEditNode: boolean; workspaceScope: WorkspaceScope }>,
  requestedScope: string
): boolean {
  return authority.canEditNode && jcsCanonicalize(authority.workspaceScope) === requestedScope;
}

function canInspectDraftNode(node: CanonicalNode, session: CanvasDraftSession): boolean {
  return node.role === 'input' || session.workingSet.visibleNodeIds.includes(node.id);
}

export function useCanvasInspectorCommands({
  canonicalNodesById,
  inspectorNode,
  runDraftSessionCommand,
  workspaceScope,
  canEditNode = false,
}: UseCanvasInspectorCommandsArgs) {
  const applySynchronousDraft = useCallback(
    (nodeId: string, draft: CanvasInspectorNodeDraft): CanvasInspectorNodeDraftApplyResult =>
      runDraftSessionCommand((currentSession) => {
        const node = currentSession.localNodeCatalog?.[nodeId] ?? canonicalNodesById.get(nodeId);
        if (node == null || !canInspectDraftNode(node, currentSession))
          return { outcome: 'rejected', reason: 'node_unavailable' } as const;
        return applyCanvasInspectorNodeDraftToSession({
          canonicalNodesById,
          draftSession: currentSession,
          node,
          draft,
          workspaceScope,
        });
      }),
    [canonicalNodesById, runDraftSessionCommand, workspaceScope]
  );
  const submit = useCanvasColumnDraftCommand(runDraftSessionCommand);
  const observeOutput = useCanvasDbtOutputObserver();
  const authority = useRef({ canonicalNodesById, workspaceScope, canEditNode, observeOutput });
  authority.current = { canonicalNodesById, workspaceScope, canEditNode, observeOutput };
  const applyNodeDraft = useMemo<CanvasApplyNodeDraft>(() => {
    const apply = (
      nodeId: string,
      draft: CanvasInspectorNodeDraft,
      changes?: CanvasInspectorNodeDraftInputChanges
    ): CanvasInspectorNodeDraftApplyResult | Promise<CanvasInspectorNodeDraftApplyResult> => {
      if (changes == null) return applySynchronousDraft(nodeId, draft);
      const requestedScope = jcsCanonicalize(workspaceScope);
      return submit(
        async (draftSession, queueSignal) => {
          const current = authority.current;
          const rejected = { outcome: 'rejected', reason: 'node_unavailable' } as const;
          if (!ownsInspectorCommand(current, requestedScope)) return rejected;
          const nodes = resolveCanvasDraftNodes(draftSession, current.canonicalNodesById);
          const node = nodes.find((candidate) => candidate.id === nodeId);
          if (node == null) return rejected;
          const identity = jcsCanonicalize(nodes);
          const signal =
            changes.signal == null ? queueSignal : AbortSignal.any([queueSignal, changes.signal]);
          const result = await applyCanvasInspectorNodeDraftWithInputsToSession({
            draftSession,
            canonicalNodesById: current.canonicalNodesById,
            node,
            draft,
            workspaceScope: current.workspaceScope,
            editable: current.canEditNode,
            observeOutput: current.observeOutput,
            pluginPorts: getPluginPortMap(),
            changes: { ...changes, signal },
          });
          signal.throwIfAborted();
          const latest = authority.current;
          if (!ownsInspectorCommand(latest, requestedScope)) return rejected;
          const currentNodes = resolveCanvasDraftNodes(draftSession, latest.canonicalNodesById);
          return jcsCanonicalize(currentNodes) === identity ? result : rejected;
        },
        () => ({ outcome: 'rejected', reason: 'node_unavailable' }) as const
      );
    };
    return apply as CanvasApplyNodeDraft;
  }, [applySynchronousDraft, submit, workspaceScope]);
  const applyInspectorNodeDraft = useCallback(
    (draft: CanvasInspectorNodeDraft): CanvasInspectorNodeDraftApplyResult =>
      inspectorNode == null
        ? { outcome: 'rejected', reason: 'node_unavailable' }
        : applyNodeDraft(inspectorNode.id, draft),
    [applyNodeDraft, inspectorNode]
  );
  const setInstanceSource = useCallback(
    (
      nodeId: string,
      binding: CanonicalNode['instanceSource']
    ): CanvasInspectorNodeDraftApplyResult =>
      runDraftSessionCommand((session) => {
        if (!canEditNode || inspectorNode?.id !== nodeId)
          return { outcome: 'rejected', reason: 'node_unavailable' } as const;
        return changeCanvasInstanceSource({
          session,
          catalog: canonicalNodesById,
          nodeId,
          binding,
        });
      }),
    [canEditNode, inspectorNode, canonicalNodesById, runDraftSessionCommand]
  );
  const setNodeMaterialization = useCallback(
    (nodeId: string, materialized: string): CanvasInspectorNodeDraftApplyResult =>
      runDraftSessionCommand((currentSession) => {
        const node = resolveCanvasDraftNodes(currentSession, canonicalNodesById).find(
          (candidate) => candidate.id === nodeId
        );
        if (!canEditNode || !canConfigureNativeMaterialization(node))
          return { outcome: 'rejected', reason: 'node_unavailable' } as const;
        const draft = createCanvasInspectorNodeDraft(node);
        if (draft.dvt?.kind !== 'transform')
          return { outcome: 'rejected', reason: 'invalid_draft' } as const;
        return applyCanvasInspectorNodeDraftToSession({
          canonicalNodesById,
          draftSession: currentSession,
          node,
          workspaceScope,
          draft: { ...draft, dvt: withDvtTransformMaterialization(draft.dvt, materialized) },
        });
      }),
    [canEditNode, canonicalNodesById, runDraftSessionCommand, workspaceScope]
  );

  // Resolve the current aggregate inside the command: card data is only a presentation snapshot.
  const setNodeIcon = useCallback(
    (nodeId: string, modelIcon: CanvasModelIconPreference): CanvasInspectorNodeDraftApplyResult =>
      runDraftSessionCommand((currentSession) => {
        const node = resolveCanvasDraftNodes(currentSession, canonicalNodesById).find(
          (candidate) => candidate.id === nodeId
        );
        if (!canEditNode || node == null)
          return { outcome: 'rejected', reason: 'node_unavailable' } as const;
        if (!isCanvasModelIconAllowed(node, modelIcon))
          return { outcome: 'rejected', reason: 'invalid_draft' } as const;
        return applyCanvasInspectorNodeDraftToSession({
          canonicalNodesById,
          draftSession: currentSession,
          node,
          workspaceScope,
          draft: { ...createCanvasInspectorNodeDraft(node), modelIcon },
        });
      }),
    [canEditNode, canonicalNodesById, runDraftSessionCommand, workspaceScope]
  );

  return {
    applyNodeDraft,
    applyInspectorNodeDraft,
    setInstanceSource,
    setNodeMaterialization,
    setNodeIcon,
  };
}
