/** Own atomic updates of the Model's discardable relation graph. */
import { useCallback, useState, type SetStateAction } from 'react';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import type { PendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import {
  emptyGraph,
  initializeDraftOutput,
  retainReferencedModelCopies,
  type GraphSnapshot,
} from './canvasRelationalTreeDraftGraph';

export function useCanvasRelationalDraftGraph() {
  const [graph, setGraph] = useState(emptyGraph);
  const updateGraph = useCallback(
    <K extends keyof GraphSnapshot>(key: K, update: SetStateAction<GraphSnapshot[K]>) => {
      setGraph((current) => {
        const value =
          typeof update === 'function'
            ? (update as (previous: GraphSnapshot[K]) => GraphSnapshot[K])(current[key])
            : update;
        return value === current[key]
          ? current
          : retainReferencedModelCopies({ ...current, [key]: value });
      });
    },
    []
  );
  const setJoinDraft = useCallback(
    (update: SetStateAction<SubstraitDocument | null>) => updateGraph('joinDraft', update),
    [updateGraph]
  );
  const setPendingSources = useCallback(
    (update: SetStateAction<readonly PendingSourceOccurrence[]>) =>
      updateGraph('pendingSources', update),
    [updateGraph]
  );
  const setStagedOperations = useCallback(
    (update: SetStateAction<readonly CanvasStagedOperation[]>) =>
      updateGraph('stagedOperations', update),
    [updateGraph]
  );
  const setOutputRelationId = useCallback(
    (update: SetStateAction<string | null>) => updateGraph('outputRelationId', update),
    [updateGraph]
  );
  return {
    graph,
    setGraph,
    updateGraph,
    setJoinDraft,
    setPendingSources,
    setStagedOperations,
    setOutputRelationId,
    commitJoinExtension: useCallback(
      (expected: GraphSnapshot, stage: CanvasStagedOperation, movesOutput: boolean) => {
        setGraph((current) =>
          current !== expected
            ? current
            : {
                ...current,
                stagedOperations: [...current.stagedOperations, stage],
                outputRelationId: movesOutput ? stage.id : current.outputRelationId,
              }
        );
      },
      []
    ),
    commitInputRecovery: useCallback(
      (expected: GraphSnapshot, recovery: NonNullable<GraphSnapshot['inputRecovery']>) => {
        setGraph((current) =>
          current !== expected
            ? current
            : { ...current, joinDraft: recovery.document, inputRecovery: recovery }
        );
      },
      []
    ),
    commitOutputInitialization: useCallback(
      (expected: GraphSnapshot, document: SubstraitDocument, consumedIds: readonly string[]) => {
        setGraph((current) =>
          current === expected ? initializeDraftOutput(current, document, consumedIds) : current
        );
      },
      []
    ),
  };
}
