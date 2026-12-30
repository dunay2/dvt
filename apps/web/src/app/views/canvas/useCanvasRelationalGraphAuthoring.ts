/** Commands for a freely connected producer/consumer draft graph. */
import { useCanvasConnectionInsertion } from './useCanvasConnectionInsertion';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { createSourceOccurrenceActions } from './relational-source-occurrence/sourceOccurrenceActions';
import type { useCanvasRelationalTreeDraftState } from './useCanvasRelationalTreeDraftState';
import { useCanvasStagedOperationSession } from './useCanvasStagedOperationSession';
import { useCanvasStagedOperationConfiguration } from './useCanvasStagedOperationConfiguration';
import { createCanvasCanonicalGraphEditingCommands } from './canvasCanonicalGraphEditingCommand';
import { createCanvasRelationalOutputActions } from './canvasRelationalOutputActions';
import type { CanvasStagedInputTarget } from './canvasStagedOperationActions';
import { currentCanonicalJoinRoot, planCanvasJoinExtension } from './canvasJoinExtension';

export function useCanvasRelationalGraphAuthoring(
  args: Readonly<
    Parameters<typeof createCanvasCanonicalGraphEditingCommands>[0] & {
      inputs: readonly CanvasDvtCompositionInput[];
      state: ReturnType<typeof useCanvasRelationalTreeDraftState>;
      outputRelationId: string | null;
    }
  >
) {
  const { analysis, editable, inputs, outputRelationId, start, state } = args;
  const canonical = createCanvasCanonicalGraphEditingCommands(args);
  const configure = useCanvasStagedOperationConfiguration({ analysis, inputs, state });
  const canonicalIds =
    analysis?.document?.sidecar.relations.map((relation) => relation.relationId) ?? [];
  // Every non-root relation in the canonical tree already has a consumer.
  const canonicalConsumers = canonicalIds.filter((id) => id !== analysis?.session.rootId);
  const producerIds = [
    ...canonicalIds,
    ...state.pendingSources.map((source) => source.read.binding.relationId),
    ...state.stagedOperations.map((operation) => operation.id),
  ];
  const consumedProducerIds =
    outputRelationId == null ? canonicalConsumers : [...canonicalConsumers, outputRelationId];
  const connectionScope = { editable, producerIds, consumedProducerIds };
  const canonicalConnectionScope = {
    ...connectionScope,
    consumedProducerIds: outputRelationId == null ? [] : [outputRelationId],
  };
  const staged = useCanvasStagedOperationSession({
    analysis,
    ...connectionScope,
    start,
    state,
    configure,
  });
  const occurrences = createSourceOccurrenceActions({
    editable,
    session: analysis?.document == null ? null : analysis.session,
    revision: analysis?.revision ?? 0,
    inputs,
    start,
    pending: state.pendingSources,
    setPending: state.setPendingSources,
    selectedId: state.pendingSourceId,
    setSelectedId: state.setPendingSourceId,
  });
  const appendJoin = (id: string, relationId: string): boolean => {
    const extension = planCanvasJoinExtension(
      {
        ...connectionScope,
        outputId: outputRelationId,
        operations: state.stagedOperations,
        canonicalJoinRoot: currentCanonicalJoinRoot(analysis),
      },
      id,
      relationId
    );
    if (extension == null || !start()) return false;
    state.commitJoinExtension(state.graphSnapshot, configure(extension), outputRelationId === id);
    return true;
  };
  return {
    insertion: useCanvasConnectionInsertion(args),
    disconnectRelation: canonical.disconnect,
    occurrences: {
      ...occurrences,
      drop: (id: string) => {
        staged.clearSelection();
        return occurrences.drop(id);
      },
      add: (id: string) => {
        staged.clearSelection();
        occurrences.add(id);
      },
      select: (id: string) => {
        staged.clearSelection();
        occurrences.select(id);
      },
    },
    staged: {
      ...staged,
      stage: (operation: Parameters<typeof staged.stage>[0]) => {
        occurrences.clearSelection();
        return staged.stage(operation);
      },
      select: (id: string) => {
        occurrences.clearSelection();
        staged.select(id);
      },
      connect: (id: string, port: CanvasStagedInputTarget, relationId: string) => {
        if (port === 'join-body') {
          const accepted =
            staged.connect(id, port, relationId) === true || appendJoin(id, relationId);
          if (accepted) occurrences.clearSelection();
          return accepted;
        }
        occurrences.clearSelection();
        const operations = state.stagedOperations;
        if (operations.some((operation) => operation.id === id))
          return void staged.connect(id, port, relationId);
        canonical.connect(id, port, relationId, canonicalConnectionScope, operations);
      },
    },
    output: createCanvasRelationalOutputActions({ ...args, producerIds, canonicalConsumers }),
  } as const;
}
