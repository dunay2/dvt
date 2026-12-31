/** Owned concern: publish Canvas route posture into the shell operational drawer. */
import { useEffect, useMemo, useRef } from 'react';

import type { CanvasOperationalDrawerSurfacePolicy } from '../../plugins/canvasSurfaceStrategyContracts';
import { useOperationalDrawerContributionStore } from '../../components/shell/operationalDrawerContributionStore';
import type { PlanRunReadinessReadModel } from './canvasPlanReadiness';
import type { CanvasShellPanels, CanvasShellChromeState } from './canvasShell.types';
import type { CanvasExecutionSelectionRecoveryCommands } from '../../types/canvasExecutionSelectionRecovery';
import type { OperationalDrawerDataSampleTab } from '../../components/shell/operationalDrawerContributionStore';
import type { OperationalDrawerTab } from '../../components/shell/operationalDrawerContributionStore';
import { buildCanvasOperationalDrawerContribution } from './canvasOperationalDrawerContribution';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import {
  isCanvasInspectorScopeCurrent,
  type CanvasInspectorWorkspaceScope,
} from '../../stores/canvasInspectorTarget';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import type { RunSnapshot } from '../../ports/runs';

export type CanvasOperationalDrawerContributionRegistrarProps = Readonly<{
  policy: CanvasOperationalDrawerSurfacePolicy;
  activeModelId?: string;
  panels: CanvasShellPanels;
  chromeState: CanvasShellChromeState;
  runSnapshot?: RunSnapshot | null;
  onPreviewExecutionPlan: () => void;
  onReviewPreviewOutput?: () => void;
  onStartRun: () => void;
  selectionRecoveryCommands: CanvasExecutionSelectionRecoveryCommands | null;
  dataSampleTabs: readonly OperationalDrawerDataSampleTab[];
  operationDataTab?: OperationalDrawerTab;
  sqlTabs?: readonly OperationalDrawerTab[];
}>;

export function CanvasOperationalDrawerContributionRegistrar({
  activeModelId,
  onPreviewExecutionPlan,
  onReviewPreviewOutput,
  onStartRun,
  panels,
  policy,
  chromeState,
  runSnapshot,
  selectionRecoveryCommands,
  dataSampleTabs,
  operationDataTab,
  sqlTabs,
}: CanvasOperationalDrawerContributionRegistrarProps): null {
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const copy = useMemo(() => resolveCanvasViewCopy(applicationLanguage), [applicationLanguage]);
  const registerOperationalDrawerContribution = useOperationalDrawerContributionStore(
    (state) => state.registerOperationalDrawerContribution
  );
  const clearOperationalDrawerContribution = useOperationalDrawerContributionStore(
    (state) => state.clearOperationalDrawerContribution
  );
  const latestCommandsRef = useRef({ onPreviewExecutionPlan, onStartRun, onReviewPreviewOutput });
  latestCommandsRef.current = { onPreviewExecutionPlan, onStartRun, onReviewPreviewOutput };
  const canReview = onReviewPreviewOutput != null;
  // The complete data-only DTO is the semantic key, including optional diagnostics.
  const allowData = policy.tabs.includes('data');
  const scopedRun = runInCanvasScope(runSnapshot, panels.inspectorAuthoring.workspaceScope);
  const observedRunId = scopedRun?.runId;
  const observedRunStatus = scopedRun?.status;
  const readinessKey = JSON.stringify(chromeState.planRunReadiness);
  const readiness = useMemo(
    () => JSON.parse(readinessKey) as PlanRunReadinessReadModel,
    [readinessKey]
  );
  const contribution = useMemo(
    () =>
      buildCanvasOperationalDrawerContribution({
        allowData,
        activeModelId,
        canPlan: panels.userPermissions.canPlan,
        activeRunId: panels.activeRunId ?? null,
        observedRun:
          observedRunId && observedRunStatus
            ? { runId: observedRunId, status: observedRunStatus }
            : undefined,
        canPlanGraph: chromeState.canPlanGraph,
        canStartRun: chromeState.canStartRun,
        planRunReadiness: readiness,
        selectionRecovery: chromeState.executionSelectionRecovery,
        selectionRecoveryCommands,
        selectionRecoveryMessages: copy,
        dataSampleTabs,
        operationDataTab,
        sqlTabs,
        copy,
        onPreviewExecutionPlan: () => latestCommandsRef.current.onPreviewExecutionPlan(),
        onReviewPreviewOutput: canReview
          ? () => latestCommandsRef.current.onReviewPreviewOutput?.()
          : undefined,
        onStartRun: () => latestCommandsRef.current.onStartRun(),
      }),
    [
      readiness,
      activeModelId,
      canReview,
      chromeState.canPlanGraph,
      chromeState.canStartRun,
      chromeState.executionSelectionRecovery,
      copy,
      dataSampleTabs,
      panels.activeRunId,
      observedRunId,
      observedRunStatus,
      panels.userPermissions.canPlan,
      allowData,
      operationDataTab,
      sqlTabs,
      selectionRecoveryCommands,
    ]
  );

  const committedContributionRef = useRef<typeof contribution | null>(null);
  useEffect(() => {
    committedContributionRef.current = contribution;
    registerOperationalDrawerContribution(contribution);
  }, [contribution, registerOperationalDrawerContribution]);

  useEffect(
    () => () => {
      const committed = committedContributionRef.current;
      if (committed != null) clearOperationalDrawerContribution(committed);
    },
    [clearOperationalDrawerContribution]
  );

  return null;
}

function runInCanvasScope(
  snapshot: RunSnapshot | null | undefined,
  scope: CanvasInspectorWorkspaceScope | undefined
): RunSnapshot | undefined {
  if (snapshot == null || scope == null) return undefined;
  const { tenantId, projectId, environment } = snapshot;
  if (!tenantId) return undefined;
  if (!projectId) return undefined;
  if (!environment) return undefined;
  const runScope = { tenantId, projectId, environmentId: environment };
  return isCanvasInspectorScopeCurrent(runScope, scope) ? snapshot : undefined;
}
