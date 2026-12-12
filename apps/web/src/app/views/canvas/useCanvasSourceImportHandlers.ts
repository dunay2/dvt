/**
 * Owned concern: adopt source registration receipts and refresh the authoritative catalogue.
 * @baseline GH-3610: only an explicit drop admits a registered source to the visible graph.
 * @decision Keep import focus in the explorer; do not queue placement or change coordinates.
 * @consequence Import cannot alter graph selection, topology or viewport.
 * @version 1.0.0
 */

import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { CanvasSourceImportHandlers } from './canvasMutationHandlers.types';
import type { ImportSourcesResult } from '../../ports/workspace';
import { queryKeys } from '../../queries/queryKeys';
import { canvasDraftSession } from './canvasDraftSession';
import type { CanvasSourceImportContracts } from './canvasMutationHandlerContracts';

type UseCanvasSourceImportHandlersArgs = CanvasSourceImportContracts;

type UseCanvasSourceImportHandlersResult = CanvasSourceImportHandlers;

export function useCanvasSourceImportHandlers({
  effects,
  policy,
}: UseCanvasSourceImportHandlersArgs): UseCanvasSourceImportHandlersResult {
  const { setDraftSession, setCurrentPlan, invalidateInFlightSaveAttempt } = effects;
  const { canMutateGraph, workspaceLayoutKey } = policy;

  const queryClient = useQueryClient();
  const [importedNodeFocusIds, setImportedNodeFocusIds] = useState<string[]>([]);

  const adoptSourceRevision = useCallback(
    async (revision: string | undefined) => {
      setCurrentPlan(null);
      invalidateInFlightSaveAttempt();
      setDraftSession((current) =>
        canvasDraftSession.machine.adoptExternalRevision(current, revision)
      );
      const keys = queryKeys.workspace.forLayout(workspaceLayoutKey);
      await Promise.all(
        [keys.graphDraft(), keys.fileTree(), keys.fileContentRoot()].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }, { throwOnError: true })
        )
      );
    },
    [
      invalidateInFlightSaveAttempt,
      queryClient,
      setCurrentPlan,
      setDraftSession,
      workspaceLayoutKey,
    ]
  );

  const handleSourceImportComplete = useCallback(
    ({ outcome }: ImportSourcesResult) => {
      if (!canMutateGraph || outcome.kind !== 'graph-draft') return;
      setImportedNodeFocusIds(outcome.importedNodeIds);
      void adoptSourceRevision(outcome.draftRevision).catch(() => undefined);
    },
    [canMutateGraph, adoptSourceRevision]
  );

  const handleImportedNodeFocusComplete = useCallback(() => {
    setImportedNodeFocusIds([]);
  }, []);

  return {
    adoptSourceRevision,
    importedNodeFocusIds,
    handleSourceImportComplete,
    handleImportedNodeFocusComplete,
  };
}
