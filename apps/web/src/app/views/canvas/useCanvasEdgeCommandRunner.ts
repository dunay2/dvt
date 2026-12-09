/** Owned concern: serialize Canvas edge command effects over one local snapshot. */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { Connection, Edge } from '@xyflow/react';
import type { WorkspaceGraphAuthoringEdgeExecutionGateCommand } from '@dvt/contracts';

import type { PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasDraftSession } from './canvasDraftSession';
import {
  applyCanvasEdgeGate,
  runCanvasEdgeAdmission,
  type CanvasEdgeCommand,
} from './canvasEdgeCommandEffects';
import type {
  CanvasEdgeAdmissionRejection,
  CanvasEdgeAdmissionTransaction,
} from './canvasEdgeAdmissionTransaction';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';

type CanvasEdgeCommandRunnerState = {
  canonicalNodesById: Map<string, CanonicalNode>;
  draftSession: CanvasDraftSession;
  edges: Edge[];
};

type CanvasEdgeCommandRunnerEffects = {
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  setDraftSession: Dispatch<SetStateAction<CanvasDraftSession>>;
};

type UseCanvasEdgeCommandRunnerArgs = {
  state: CanvasEdgeCommandRunnerState;
  effects: CanvasEdgeCommandRunnerEffects;
  pluginPortMap: PluginPortMap;
  canEditEdges: boolean;
  observeOutput?: ObserveCanvasDbtOutput;
};

type RunCanvasEdgeCreationCommandArgs = {
  connection: Connection;
  onNoop?: (rejection: CanvasEdgeAdmissionRejection) => void;
  onCreated?: () => void;
};

type RunCanvasEdgeReconnectCommandArgs = {
  edge: Edge;
  connection: Connection;
  onNoop?: (rejection: CanvasEdgeAdmissionRejection) => void;
  onReconnected?: () => void;
};

export type RunCanvasEdgeCreationCommand = (
  args: RunCanvasEdgeCreationCommandArgs
) => Promise<CanvasEdgeAdmissionTransaction>;

export type RunCanvasEdgeReconnectCommand = (
  args: RunCanvasEdgeReconnectCommandArgs
) => Promise<CanvasEdgeAdmissionTransaction>;

export type CanvasEdgeCommandRunner = {
  createConnection: RunCanvasEdgeCreationCommand;
  reconnectEdge: RunCanvasEdgeReconnectCommand;
  setExecutionGate: (args: {
    sourceId: string;
    targetId: string;
    gate: WorkspaceGraphAuthoringEdgeExecutionGateCommand;
  }) => boolean;
};

export function useCanvasEdgeCommandRunner({
  state,
  effects,
  pluginPortMap,
  canEditEdges,
  observeOutput,
}: UseCanvasEdgeCommandRunnerArgs): CanvasEdgeCommandRunner {
  const { canonicalNodesById, draftSession, edges } = state;
  const { setDraftSession, setEdges } = effects;
  const latestEdgesRef = useRef(edges);
  const latestDraftSessionRef = useRef(draftSession);
  latestEdgesRef.current = edges;
  latestDraftSessionRef.current = draftSession;
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const policy = useMemo(
    () => ({ canEditEdges, canonicalNodesById, pluginPortMap, observeOutput }),
    [canEditEdges, canonicalNodesById, pluginPortMap, observeOutput]
  );
  const latestPolicy = useRef(policy);
  latestPolicy.current = policy;

  const runEdgeCommand = useCallback(
    (command: CanvasEdgeCommand) =>
      runCanvasEdgeAdmission(command, {
        policy,
        latestPolicy,
        active,
        latestDraftSessionRef,
        latestEdgesRef,
        setDraftSession,
        setEdges,
      }),
    [policy, setDraftSession, setEdges]
  );

  const createConnectionCommand = useCallback<RunCanvasEdgeCreationCommand>(
    ({ onCreated, ...command }) => runEdgeCommand({ ...command, onAccepted: onCreated }),
    [runEdgeCommand]
  );

  const reconnectEdgeCommand = useCallback<RunCanvasEdgeReconnectCommand>(
    ({ onReconnected, ...command }) => runEdgeCommand({ ...command, onAccepted: onReconnected }),
    [runEdgeCommand]
  );

  const setExecutionGateCommand = useCallback<CanvasEdgeCommandRunner['setExecutionGate']>(
    (command) =>
      active.current &&
      latestPolicy.current.canEditEdges &&
      applyCanvasEdgeGate(command, latestDraftSessionRef, setDraftSession),
    [setDraftSession]
  );

  return {
    createConnection: createConnectionCommand,
    reconnectEdge: reconnectEdgeCommand,
    setExecutionGate: setExecutionGateCommand,
  };
}
