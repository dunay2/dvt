/** Owned concern: serialize Canvas column-authoring commands over the latest draft session. */
import { useCallback, useMemo } from 'react';

import type {
  GraphNodeCalculatedColumnIdentity,
  GraphNodeInputMapping,
  GraphNodeColumnFunctionApplyResult,
  GraphNodeColumnOutputToggleIdentity,
  GraphNodeColumnReorderIdentity,
  GraphNodeStructuredFieldIdentity,
} from '../../plugins/graph/graphNodeColumnContracts';
import type { CanonicalNode } from '../../types/canonical';
import { applyToggleOutput, applyReorderOutput } from './canvasColumnOutputCommandAdapter';
import type { CanvasColumnMappingResult } from './canvasColumnMappingModel';
import { applyCanvasCalculatedColumn } from './canvasCalculatedColumnAuthoring';
import type { CanvasDraftSession } from './canvasDraftSession';
import type { CanvasDraftSessionCommandRunner } from './useCanvasWorkspaceDraftSession';
import { useCanvasRelationOutputCommand } from './useCanvasRelationOutputCommand';
import { useCanvasColumnDraftCommand } from './useCanvasColumnDraftCommand';
import { bindCanvasInputField, removeCanvasInputField } from './canvasInputBindingAuthoring';
import { applyCanvasStructuredField } from './canvasStructuredFieldAuthoring';
import type { PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';

type CanvasColumnAuthoringCommandRunnerState = {
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  draftSession: CanvasDraftSession;
};

type CanvasColumnAuthoringCommandRunnerEffects = {
  runDraftSessionCommand: CanvasDraftSessionCommandRunner;
};

type UseCanvasColumnAuthoringCommandRunnerArgs = {
  state: CanvasColumnAuthoringCommandRunnerState;
  effects: CanvasColumnAuthoringCommandRunnerEffects;
  editable?: boolean;
  observeOutput?: ObserveCanvasDbtOutput;
};

export type CanvasColumnAuthoringCommandRunner = {
  mapInput: (
    identity: GraphNodeInputMapping,
    pluginPortMap?: PluginPortMap
  ) => Promise<CanvasColumnMappingResult>;
  removeInput: (identity: GraphNodeInputMapping) => Promise<CanvasColumnMappingResult>;
  toggleOutput: (
    identity: GraphNodeColumnOutputToggleIdentity
  ) => Promise<CanvasColumnMappingResult>;
  reorderOutput: (identity: GraphNodeColumnReorderIdentity) => Promise<CanvasColumnMappingResult>;
  addCalculated: (
    identity: GraphNodeCalculatedColumnIdentity
  ) => Promise<GraphNodeColumnFunctionApplyResult>;
  applyStructured: (
    identity: GraphNodeStructuredFieldIdentity
  ) => GraphNodeColumnFunctionApplyResult;
};

export function useCanvasColumnAuthoringCommandRunner({
  state,
  effects,
  editable = true,
  observeOutput,
}: UseCanvasColumnAuthoringCommandRunnerArgs): CanvasColumnAuthoringCommandRunner {
  const { canonicalNodesById } = state;
  const { runDraftSessionCommand } = effects;
  const authority = useMemo(
    () => ({ editable, canonicalNodesById, observeOutput }),
    [editable, canonicalNodesById, observeOutput]
  );
  const submit = useCanvasColumnDraftCommand(runDraftSessionCommand, authority);
  const runOutput = useCanvasRelationOutputCommand(canonicalNodesById, submit);
  const { mapInput, removeInput } = useCanvasInputCommands({
    canonicalNodesById,
    submit,
    observeOutput,
  });
  const toggleOutput = useCallback(
    (identity: GraphNodeColumnOutputToggleIdentity) =>
      runOutput(identity, (currentDraftSession) =>
        applyToggleOutput(currentDraftSession, canonicalNodesById, identity)
      ),
    [canonicalNodesById, runOutput]
  );

  const reorderOutput = useCallback(
    (identity: GraphNodeColumnReorderIdentity) =>
      runOutput(identity, (currentDraftSession) =>
        applyReorderOutput(currentDraftSession, canonicalNodesById, identity)
      ),
    [canonicalNodesById, runOutput]
  );

  const { addCalculated, applyStructured } = useCanvasComputedColumnCommands({
    canonicalNodesById,
    submit,
    runDraftSessionCommand,
  });

  return useMemo(
    () => ({
      mapInput,
      removeInput,
      toggleOutput,
      reorderOutput,
      addCalculated,
      applyStructured,
    }),
    [addCalculated, applyStructured, reorderOutput, toggleOutput, mapInput, removeInput]
  );
}

function useCanvasInputCommands({
  canonicalNodesById,
  submit,
  observeOutput,
}: {
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  submit: ReturnType<typeof useCanvasColumnDraftCommand>;
  observeOutput?: ObserveCanvasDbtOutput;
}): Pick<CanvasColumnAuthoringCommandRunner, 'mapInput' | 'removeInput'> {
  const mapInput = useCallback(
    (identity: GraphNodeInputMapping, pluginPortMap?: PluginPortMap) =>
      submit(
        (draftSession, signal) =>
          bindCanvasInputField({
            draftSession,
            canonicalNodesById,
            ...identity,
            signal,
            pluginPortMap,
            observeOutput,
          }),
        () => ({ outcome: 'rejected' as const, reason: 'invalid_transform_authority' as const })
      ),
    [canonicalNodesById, observeOutput, submit]
  );
  const removeInput = useCallback(
    (identity: GraphNodeInputMapping) =>
      submit(
        (draftSession, signal) =>
          removeCanvasInputField({ draftSession, canonicalNodesById, ...identity, signal }),
        () => ({ outcome: 'rejected' as const, reason: 'invalid_transform_authority' as const })
      ),
    [canonicalNodesById, submit]
  );
  return { mapInput, removeInput };
}

function useCanvasComputedColumnCommands({
  canonicalNodesById,
  submit,
  runDraftSessionCommand,
}: {
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  submit: ReturnType<typeof useCanvasColumnDraftCommand>;
  runDraftSessionCommand: CanvasDraftSessionCommandRunner;
}): Pick<CanvasColumnAuthoringCommandRunner, 'addCalculated' | 'applyStructured'> {
  const addCalculated = useCallback(
    async (
      identity: GraphNodeCalculatedColumnIdentity
    ): Promise<GraphNodeColumnFunctionApplyResult> => {
      const result = await submit(
        (currentDraftSession) =>
          applyCanvasCalculatedColumn({
            draftSession: currentDraftSession,
            canonicalNodesById,
            request: identity,
          }),
        () => ({ outcome: 'rejected' as const, reason: 'invalid_document' as const })
      );
      return result.outcome === 'applied'
        ? { outcome: 'applied', createdFieldId: result.createdFieldId }
        : result;
    },
    [canonicalNodesById, submit]
  );

  const applyStructured = useCallback(
    (identity: GraphNodeStructuredFieldIdentity): GraphNodeColumnFunctionApplyResult => {
      const result = runDraftSessionCommand((currentDraftSession) =>
        applyCanvasStructuredField({
          draftSession: currentDraftSession,
          canonicalNodesById,
          request: identity,
        })
      );
      return result.outcome === 'applied'
        ? { outcome: 'applied', createdFieldId: result.createdFieldId }
        : result;
    },
    [canonicalNodesById, runDraftSessionCommand]
  );
  return { addCalculated, applyStructured };
}
