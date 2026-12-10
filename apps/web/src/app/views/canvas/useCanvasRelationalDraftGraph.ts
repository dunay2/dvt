/** Own atomic updates of the Model's discardable relation graph. */
import { useCallback, useMemo, useState, type SetStateAction } from 'react';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import type { PendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import {
  emptyGraph,
  initializeDraftOutput,
  retainReferencedModelCopies,
  type GraphSnapshot,
} from './canvasRelationalTreeDraftGraph';

type UpdateGraph = <K extends keyof GraphSnapshot>(
  key: K,
  update: SetStateAction<GraphSnapshot[K]>
) => void;

function useGraphSetters(updateGraph: UpdateGraph) {
  return useMemo(
    () => ({
      setJoinDraft: (update: SetStateAction<SubstraitDocument | null>) =>
        updateGraph('joinDraft', update),
      setPendingSources: (update: SetStateAction<readonly PendingSourceOccurrence[]>) =>
        updateGraph('pendingSources', update),
      setStagedOperations: (update: SetStateAction<readonly CanvasStagedOperation[]>) =>
        updateGraph('stagedOperations', update),
      setOutputRelationId: (update: SetStateAction<string | null>) =>
        updateGraph('outputRelationId', update),
    }),
    [updateGraph]
  );
}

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
  const setters = useGraphSetters(updateGraph);
  return {
    graph,
    setGraph,
    updateGraph,
    ...setters,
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
