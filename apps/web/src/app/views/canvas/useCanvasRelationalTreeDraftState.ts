/** Owned concern: own the discardable relation draft and reset/hydrate it atomically. */
import { useCallback, useState } from 'react';
import type { CanvasRelationalOperation } from './canvasRelationalOperationChoices';
import type { RelationalApplyRejection } from './canvasRelationalTreeWorkbench.types';
import type { CanvasRelationalTreeSeedHydration } from './useCanvasRelationalTreeExistingSeed';
import { useCanvasRelationalOperandSlots } from './useCanvasRelationalOperandSlots';
import type { PendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import type { CardPosition } from './canvasRelationalTreeGeometry';
import { useCanvasRelationalDraftGraph } from './useCanvasRelationalDraftGraph';
import type { CanvasModelCompositionCopy } from './canvasModelCompositionCandidate';
import {
  emptyGraph,
  initializeCanvasRelationalTreeDraftGraph,
  retainReferencedModelCopies,
  type GraphSnapshot,
} from './canvasRelationalTreeDraftGraph';

export function useCanvasRelationalTreeDraftState() {
  const [operation, setOperation] = useState<CanvasRelationalOperation | null>(null);
  const [active, setActive] = useState(false);
  const graphState = useCanvasRelationalDraftGraph();
  const { graph, setGraph, updateGraph } = graphState;
  const { joinDraft, pendingSources, stagedOperations, outputRelationId } = graph;
  const [pendingSourceId, setPendingSourceId] = useState<string | null>(null);
  const [selectedStagedOperationId, setSelectedStagedOperationId] = useState<string | null>(null);
  const [positions, setPositions] = useState<ReadonlyMap<string, CardPosition>>(() => new Map());
  const [applyRejection, setApplyRejection] = useState<RelationalApplyRejection | null>(null);
  const slots = useCanvasRelationalOperandSlots();
  const { resetOperands, replaceInputs } = slots;
  const reset = useCallback(() => {
    setActive(false);
    setOperation(null);
    resetOperands();
    setGraph(emptyGraph);
    setPendingSourceId(null);
    setSelectedStagedOperationId(null);
    setApplyRejection(null);
  }, [resetOperands]);
  const hydrate = useCallback(
    (seed: CanvasRelationalTreeSeedHydration) => {
      setActive(true);
      replaceInputs(seed.inputIds);
      setOperation(seed.operation);
      setSelectedStagedOperationId(null);
      setGraph((current) => initializeCanvasRelationalTreeDraftGraph(current, seed.draft));
    },
    [replaceInputs]
  );
  return {
    modelCopies: graph.modelCopies,
    appendModelCopy: (addition: CanvasModelCompositionCopy, source: PendingSourceOccurrence) => {
      setGraph((current) => ({
        ...current,
        modelCopies: [...current.modelCopies, addition],
        pendingSources: [...current.pendingSources, source],
      }));
      setPendingSourceId(source.read.binding.relationId);
      setSelectedStagedOperationId(null);
    },
    clearModelCopies: () => updateGraph('modelCopies', []),
    graphSnapshot: graph,
    // Insertion preserves the root kind, including the seed hydrated by start in this event.
    replaceTopology: (snapshot: GraphSnapshot, selected: string | null) => {
      setGraph(snapshot);
      setPendingSourceId(null);
      setSelectedStagedOperationId(selected);
    },
    commitJoinExtension: (
      expected: GraphSnapshot,
      stage: CanvasStagedOperation,
      movesOutput: boolean
    ) => {
      graphState.commitJoinExtension(expected, stage, movesOutput);
      setPendingSourceId(null);
      setSelectedStagedOperationId(stage.id);
    },
    commitInputRecovery: graphState.commitInputRecovery,
    commitOutputInitialization: graphState.commitOutputInitialization,
    slots,
    operation,
    setOperation,
    active,
    setActive,
    joinDraft,
    setJoinDraft: graphState.setJoinDraft,
    pendingSources,
    setPendingSources: graphState.setPendingSources,
    pendingSourceId,
    setPendingSourceId,
    stagedOperations,
    setStagedOperations: graphState.setStagedOperations,
    selectedStagedOperationId,
    setSelectedStagedOperationId,
    outputRelationId,
    setOutputRelationId: graphState.setOutputRelationId,
    positions,
    setPositions,
    restoreIncomplete: useCallback(
      (
        draft: Readonly<{
          sources: readonly PendingSourceOccurrence[];
          operations: readonly CanvasStagedOperation[];
          outputRelationId: string | null;
          positions: ReadonlyMap<string, CardPosition>;
        }>
      ) => {
        setActive(true);
        setGraph((current) =>
          retainReferencedModelCopies({
            ...current,
            pendingSources: draft.sources,
            stagedOperations: draft.operations,
            outputRelationId: draft.outputRelationId,
            inputRecovery: null,
          })
        );
        setPendingSourceId(null);
        setSelectedStagedOperationId(null);
        setPositions((current) => new Map([...current, ...draft.positions]));
      },
      []
    ),
    clear: () => {
      setActive(true);
      setOperation(null);
      resetOperands();
      setGraph((current) => ({
        ...emptyGraph,
        pendingSources: current.pendingSources,
        modelCopies: current.modelCopies,
      }));
      setPendingSourceId(null);
      setSelectedStagedOperationId(null);
      setApplyRejection(null);
    },
    applyRejection,
    setApplyRejection,
    reset,
    hydrate,
  };
}
