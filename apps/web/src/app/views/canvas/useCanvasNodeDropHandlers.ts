/**
 * Owned concern: admit explicit dropped nodes into the draft graph through the node lifecycle API.
 * @baseline GH-3630: screen offsets are not graph coordinates after viewport pan or zoom.
 * @decision Delegate projection to the active viewport, then preserve the graph-unit drop anchor.
 * @consequence Identity, admission, existing saved positions and movement snapping stay unchanged.
 * @version 1.0.1
 */

import { useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { useCanvasDropPosition } from './CanvasViewportProjection';
import type { CanonicalNode } from '../../types/canonical';
import type {
  CanvasNodeDropContracts,
  CanvasNodeInstantiationHandler,
} from './canvasGraphHandlerContracts';
import { canvasViewCopy, formatCanvasNodeAddedMessage } from './copy';
import { canvasNodeDropEffect, readCanvasDraftDrop } from './canvasNodeDropPayload';
import { assignCanvasSchema } from './canvasSchemaAssignment';
import { useCanvasNodeAdmissionCommandRunner } from './useCanvasNodeAdmissionCommandRunner';
import { createCanvasNodeInstance, isCanvasInstanceDefinition } from './canvasNodeInstance';
import { readWorkspaceDbtModelReference } from '@dvt/contracts';

function rejectInvalidDrop() {
  toast.error(canvasViewCopy.nodeDropPayloadInvalidMessage);
}

function canEdit(allowed: boolean) {
  if (!allowed) toast.error(canvasViewCopy.mutationUnavailableMessage);
  return allowed;
}

function useDropAdmission({ state, effects, policy }: CanvasNodeDropContracts) {
  const { canonicalNodesById, draftSession, nodes } = state;
  const { canEditEdges } = policy;
  const latest = useRef({ draftSession, nodes });
  latest.current = { draftSession, nodes };
  const runAdmissionCommand = useCanvasNodeAdmissionCommandRunner({ state, effects, policy });
  const admit = useCallback(
    (
      canonicalNode: CanonicalNode,
      position: { x: number; y: number },
      definition?: CanonicalNode
    ) => {
      const transaction = runAdmissionCommand({
        canonicalNode,
        definition,
        position,
        onNoop: (reason) => toast.info(reason),
        onAdded: (node) => toast.success(formatCanvasNodeAddedMessage(node.name)),
      });
      if (transaction.outcome === 'added') latest.current = transaction;
    },
    [runAdmissionCommand]
  );

  const instantiate = useCallback<CanvasNodeInstantiationHandler>(
    (id, position, discovered) => {
      if (!canEdit(canEditEdges)) return;
      const current = latest.current;
      const definition =
        current.draftSession.localNodeCatalog?.[id] ?? canonicalNodesById.get(id) ?? discovered;
      try {
        if (!isCanvasInstanceDefinition(definition, id, discovered != null))
          return rejectInvalidDrop();
        const names = new Set(current.nodes.map((node) => node.data.name));
        admit(
          createCanvasNodeInstance(definition, names),
          position,
          discovered == null ? undefined : definition
        );
      } catch {
        rejectInvalidDrop();
      }
    },
    [admit, canEditEdges, canonicalNodesById]
  );

  return { latest, admit, instantiate };
}

function useSchemaAssignment(
  {
    state: { canonicalNodesById },
    effects: { setNodes, setDraftSession },
    policy: { canEditEdges },
  }: CanvasNodeDropContracts,
  latest: ReturnType<typeof useDropAdmission>['latest']
) {
  return useCallback(
    (nodeId: string, schemaName: string) => {
      if (!canEdit(canEditEdges)) return;
      const result = assignCanvasSchema(
        { ...latest.current, canonicalNodesById },
        nodeId,
        schemaName
      );
      switch (result.outcome) {
        case 'missing':
          toast.error(canvasViewCopy.nodeNotFoundInGraphMessage);
          return;
        case 'empty':
          toast.info('Schema resource is empty and cannot be assigned.');
          return;
        case 'assigned':
          latest.current = result;
          setNodes(result.nodes);
          setDraftSession(result.draftSession);
          toast.success(`Schema ${result.schema} assigned to ${result.name}.`);
      }
    },
    [canEditEdges, canonicalNodesById, latest, setDraftSession, setNodes]
  );
}

export function useCanvasNodeDropHandlers(contracts: CanvasNodeDropContracts) {
  const {
    state: { canonicalNodesById },
    policy: { canEditEdges, graphStrategy },
  } = contracts;
  const { latest, admit, instantiate } = useDropAdmission(contracts);
  const position = useCanvasDropPosition();
  const handleDrop = useCallback<React.DragEventHandler<HTMLDivElement>>(
    (event) => {
      event.preventDefault();
      if (!canEdit(canEditEdges)) return;
      try {
        const payload = readCanvasDraftDrop(event.dataTransfer, graphStrategy, canonicalNodesById);
        if (!payload) return;
        if (payload.kind === 'invalid') return rejectInvalidDrop();
        if (payload.kind === 'instance') return instantiate(payload.id, position(event));
        const { node } = payload;
        if (readWorkspaceDbtModelReference(node) != null)
          instantiate(node.id, position(event), node);
        else admit(node, position(event));
      } catch {
        rejectInvalidDrop();
      }
    },
    [admit, canEditEdges, canonicalNodesById, graphStrategy, instantiate, position]
  );

  const handleDragOver = useCallback<React.DragEventHandler<HTMLDivElement>>(
    (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = canvasNodeDropEffect(event.dataTransfer, canEditEdges);
    },
    [canEditEdges]
  );
  const handleAttachSchemaToNode = useSchemaAssignment(contracts, latest);
  return {
    handleInstantiateNode: instantiate,
    handleDrop,
    handleDragOver,
    handleAttachSchemaToNode,
  };
}
