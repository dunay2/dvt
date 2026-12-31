import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';

import { usePublishedRouteBootstrap } from '../bootstrap/usePublishedRouteBootstrap';
import type { RunWorkspaceViewModel } from '../services/runs/runWorkspaceModel';
import {
  RunDetailErrorState,
  RunDetailLoadingState,
  RunListState,
  RunMissingState,
  RunsEmptyState,
  RunsErrorState,
  RunWorkspaceState,
} from './runs/RunStates';
import { useExecutionStore } from '../stores/executionStore';
import { useApplicationLanguageStore } from '../stores/applicationLanguageStore';
import { toFocusedRunModel } from './runs/focusedRunModel';
import { RunBrowser } from './runs/RunBrowser';
import { useRunListOrigin } from './runs/runListOrigin';
import { useRunWorkspace } from './runs/useRunWorkspace';
import {
  deriveRunsRouteBootstrapPresentation,
  RUN_DETAIL_ROUTE_ID,
  RUNS_ROUTE_ID,
} from './runs/runsRouteBootstrap';
import { buildRunsWorkbenchState, type RunsWorkbenchState } from './runs/runWorkbenchStateModel';
import {
  useRunControlCommands,
  type RunControlCommandController,
} from './runs/useRunControlCommands';
import { RunPublicationSample } from './runs/RunPublicationSample';

type RunsWorkbenchSurfaceProps = Readonly<{
  resolveRouteBootstrapId: (runId: string | undefined) => string;
}>;

function useFocusedRun(
  runId: string | undefined,
  workspace: RunWorkspaceViewModel | null | undefined
) {
  const setCurrentRun = useExecutionStore((state) => state.setCurrentRun);
  const currentPlan = useExecutionStore((state) => state.currentPlan);
  const observedRunId = useExecutionStore((state) => state.currentRun?.runId);
  useEffect(() => {
    if (!runId) return;
    const focused = workspace ? toFocusedRunModel(workspace, currentPlan) : null;
    if (focused) {
      setCurrentRun(focused);
      return;
    }
    if (!observedRunId) return;
    if (observedRunId !== runId || workspace !== null) setCurrentRun(null);
  }, [runId, workspace, currentPlan, observedRunId, setCurrentRun]);
}

export function RunsWorkbenchSurface({ resolveRouteBootstrapId }: RunsWorkbenchSurfaceProps) {
  const { runId } = useParams();
  const navigate = useNavigate();
  const origin = useRunListOrigin();
  const runControls = useRunControlCommands({
    onRecoveryAccepted: (recoveryRunId) => {
      void navigate(`/runs/${encodeURIComponent(recoveryRunId)}`, { state: origin.state });
    },
  });
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const data = useRunWorkspace(runId);
  useFocusedRun(runId, data.workspace);
  const state = buildRunsWorkbenchState({ runId, ...data });
  usePublishedRouteBootstrap(
    resolveRouteBootstrapId(runId),
    deriveRunsRouteBootstrapPresentation(state, applicationLanguage)
  );

  const view = renderRunsState(
    state,
    runControls,
    data.canRetryEventFeed ? data.retryEventFeed : undefined
  );
  if (!runId) return view;
  return (
    <RunBrowser
      runs={data.runsError ? [] : data.runs}
      runId={runId}
      hasDetail={state.kind === 'run-workspace'}
    >
      {view}
    </RunBrowser>
  );
}

function renderRunsState(
  state: RunsWorkbenchState,
  runControls: RunControlCommandController,
  onRetryEventFeed: (() => void) | undefined
) {
  switch (state.kind) {
    case 'runs-error':
      return <RunsErrorState message={state.message} />;
    case 'runs-empty':
      return <RunsEmptyState />;
    case 'runs-list':
      return (
        <RunListState runs={state.runs} isLoading={state.isLoading} runControls={runControls} />
      );
    case 'run-loading':
      return <RunDetailLoadingState runId={state.runId} />;
    case 'run-error':
      return <RunDetailErrorState runId={state.runId} message={state.message} />;
    case 'run-missing':
      return <RunMissingState runId={state.runId} />;
    case 'run-workspace':
      return (
        <RunWorkspaceState
          workspace={state.workspace}
          runControls={runControls}
          publicationRows={(nodeId) => (
            <RunPublicationSample snapshot={state.workspace.snapshot} nodeId={nodeId} />
          )}
          onRetryEventFeed={onRetryEventFeed}
        />
      );
  }
}

export default function RunsView() {
  return (
    <RunsWorkbenchSurface
      resolveRouteBootstrapId={(runId) => (runId ? RUN_DETAIL_ROUTE_ID : RUNS_ROUTE_ID)}
    />
  );
}
