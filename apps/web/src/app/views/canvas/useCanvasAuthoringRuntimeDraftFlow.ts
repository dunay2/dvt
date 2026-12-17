/** Owned concern: compose the draft baseline, semantic projection, lifecycle, and local draft-session state inside the Canvas authoring-runtime component. */
import { useMemo } from 'react';

import type { UseCanvasAuthoringRuntimeDraftFlowArgs } from './canvasAuthoringRuntime.types';
import { readNewCanvasCardPositions } from './canvasNodePlacement';
import { useCanvasAuthoringProjection } from './useCanvasAuthoringProjection';
import { useCanvasDraftBaseline } from './useCanvasDraftBaseline';
import { useCanvasDraftLifecycle } from './useCanvasDraftLifecycle';
import { useCanvasWorkspaceDraftSession } from './useCanvasWorkspaceDraftSession';
import { projectRetainedCanvasDefinitions } from './canvasDraftDefinitionRemoval';
import { resolveGraphDraftAuthoringCanvasId } from './canvasDraftReadModel';

export function useCanvasAuthoringRuntimeDraftFlow({
  workspaceGraphDraftAuthoringPort,
  workspaceLayoutKey,
  columnLevelLineageEnabled,
  persistedNodePositions,
  frozenNodeIds,
  canPersistDraftTransport,
  workspaceScope,
  previewProvenanceConfig,
  setCanvasNodePositions,
}: UseCanvasAuthoringRuntimeDraftFlowArgs) {
  const [draftSession, setDraftSession, runDraftSessionCommand] =
    useCanvasWorkspaceDraftSession(workspaceLayoutKey);
  const { draftQueryCache, draftRepository, graphDraftQuery } = useCanvasDraftBaseline({
    workspaceGraphDraftAuthoringPort,
    workspaceLayoutKey,
  });
  const localCanonicalNodes = useMemo(
    () =>
      draftSession.syncState === 'missing_remote'
        ? []
        : Object.values(draftSession.localNodeCatalog ?? {}),
    [draftSession.localNodeCatalog, draftSession.syncState]
  );
  const { graphModel, canonicalSnapshot } = useCanvasAuthoringProjection({
    canvasId: resolveGraphDraftAuthoringCanvasId(graphDraftQuery.data),
    graphAuthorityQuery: {
      isPending: graphDraftQuery.isPending,
      isError: graphDraftQuery.isError,
      error: graphDraftQuery.error,
    },
    visibleNodeIds: draftSession.workingSet.visibleNodeIds,
    visibleEdges: draftSession.workingSet.visibleEdges,
    draftSemanticGraph: useMemo(
      () =>
        projectRetainedCanvasDefinitions(
          graphDraftQuery.data?.semanticGraph ?? null,
          draftSession.removedDefinitionIds
        ),
      [graphDraftQuery.data?.semanticGraph, draftSession.removedDefinitionIds]
    ),
    localCanonicalNodes,
    localDefinitionEdges: draftSession.localDefinitionEdges,
    columnLevelLineageEnabled,
    persistedNodePositions,
    frozenNodeIds,
  });
  const newCardPositions = useMemo(
    () => readNewCanvasCardPositions(graphModel.nodes, persistedNodePositions),
    [graphModel.nodes, persistedNodePositions]
  );
  const lifecycle = useCanvasDraftLifecycle({
    baseline: {
      draftRepository,
      graphDraftQuery,
      draftQueryCache,
      graphAuthorityQuery: graphModel.graphAuthorityQuery,
      workspaceLayoutKey,
    },
    session: {
      draftSession,
      setDraftSession,
      canonicalSnapshot,
      persistedNodePositions,
      newCardPositions,
      setCanvasNodePositions,
    },
    projection: {
      canonicalNodes: graphModel.canonicalNodes,
      canonicalEdges: graphModel.canonicalEdges,
      workspaceScope,
      previewProvenanceConfig,
    },
    policy: {
      canPersistGraphDraft: canPersistDraftTransport,
    },
  });

  return {
    graphModel,
    refreshGraphAuthority: graphDraftQuery.refetch,
    draftReadModel: graphDraftQuery.data,
    draftSession,
    setDraftSession,
    runDraftSessionCommand,
    ...lifecycle,
  };
}
