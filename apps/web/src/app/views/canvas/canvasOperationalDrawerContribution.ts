/** Owned concern: project Canvas execution posture into the bottom operational drawer. */

import type {
  OperationalDrawerContribution,
  OperationalDrawerDataSampleTab,
  OperationalDrawerProblem,
  OperationalDrawerTab,
} from '../../components/shell/operationalDrawerContributionStore';
import type {
  CanvasExecutionSelectionRecoveryCommands,
  CanvasExecutionSelectionRecoveryReadModel,
} from '../../types/canvasExecutionSelectionRecovery';
import type { OperationalDrawerSelectionRecoveryMessages } from '../../components/shell/operationalDrawerSelectionRecoveryMessages';
import type { PlanRunReadinessBlocker, PlanRunReadinessReadModel } from './canvasPlanReadiness';
import { resolvePlanRunReadinessBlockerLabel } from './canvasReadinessPresentation';
import { resolveReadinessProblem } from './canvasOperationalDrawerProblems';
import { canvasViewCopy, type CanvasViewCopy } from './copy';
import { isActiveRunStatus } from '../../queries/runsQueries';

type BuildCanvasOperationalDrawerContributionArgs = Readonly<{
  allowData: boolean;
  canPlan: boolean;
  activeRunId: string | null;
  observedRun?: OperationalDrawerContribution['runs']['observedRun'];
  canPlanGraph: boolean;
  canStartRun: boolean;
  planRunReadiness: PlanRunReadinessReadModel;
  selectionRecovery?: CanvasExecutionSelectionRecoveryReadModel | null;
  selectionRecoveryCommands?: CanvasExecutionSelectionRecoveryCommands | null;
  selectionRecoveryMessages?: OperationalDrawerSelectionRecoveryMessages;
  copy?: CanvasViewCopy;
  onPreviewExecutionPlan: () => void;
  onReviewPreviewOutput?: () => void;
  onStartRun: () => void;
  dataSampleTabs?: readonly OperationalDrawerDataSampleTab[];
  operationDataTab?: OperationalDrawerTab;
  sqlTabs?: readonly OperationalDrawerTab[];
}>;

export function buildCanvasOperationalDrawerContribution(
  args: BuildCanvasOperationalDrawerContributionArgs
): OperationalDrawerContribution {
  const {
    observedRun,
    canStartRun,
    onPreviewExecutionPlan,
    onStartRun,
    allowData,
    copy = canvasViewCopy,
    selectionRecovery = null,
    selectionRecoveryCommands = null,
    selectionRecoveryMessages = canvasViewCopy,
    dataSampleTabs = [],
    operationDataTab,
    sqlTabs,
  } = args;
  const labelBlocker = (blocker: PlanRunReadinessBlocker): string =>
    resolvePlanRunReadinessBlockerLabel(blocker, copy);
  const { canPreviewExecutionPlan, problems, previewStatus } = buildCanvasDrawerReadiness({
    ...args,
    copy,
    labelBlocker,
  });
  const activeRunId = resolveActiveDrawerRunId(args);

  return {
    source: 'canvas',
    title: copy.operationalDrawerTitle,
    copy: buildCanvasOperationalDrawerCopy(copy),
    tabs: buildCanvasOperationalDrawerTabs({
      allowData,
      dataSampleTabs,
      operationDataTab,
      sqlTabs,
    }),
    problems: {
      items: problems,
    },
    runs: {
      activeRunId,
      ...(observedRun === undefined ? {} : { observedRun }),
      canStartRun,
      onStartRun,
      status: resolveDrawerRunStatus(activeRunId, canStartRun),
    },
    preview: {
      status: previewStatus,
      canPreview: canPreviewExecutionPlan,
      onPreviewExecutionPlan,
      selectionRecovery:
        selectionRecovery == null || selectionRecoveryCommands == null
          ? null
          : {
              model: selectionRecovery,
              commands: selectionRecoveryCommands,
              messages: selectionRecoveryMessages,
            },
    },
  };
}

function buildCanvasDrawerReadiness({
  canPlan,
  canPlanGraph,
  planRunReadiness,
  copy = canvasViewCopy,
  selectionRecovery = null,
  selectionRecoveryMessages = canvasViewCopy,
  onPreviewExecutionPlan,
  onReviewPreviewOutput,
  labelBlocker,
}: BuildCanvasOperationalDrawerContributionArgs &
  Readonly<{ labelBlocker: (blocker: PlanRunReadinessBlocker) => string }>) {
  const selectionRecoveryBlocked = selectionRecovery?.status === 'blocked';
  const canPreviewExecutionPlan = canPlan && canPlanGraph && !selectionRecoveryBlocked;
  const readinessBlockers = resolveDrawerReadinessBlockers(planRunReadiness);
  const readinessProblems = buildReadinessProblems({
    blockers: readinessBlockers,
    canPreviewExecutionPlan,
    planRunReadiness,
    labelBlocker,
    copy,
    onPreviewExecutionPlan,
    onReviewPreviewOutput,
    canPlan,
  });
  const problems = [...readinessProblems];
  if (selectionRecoveryBlocked)
    problems.push({
      id: 'execution_selection',
      severity: 'warning',
      message: selectionRecoveryMessages.selectionRecoveryProblemSummary,
      detail: selectionRecoveryMessages.selectionRecoveryProblemDetail,
      action: null,
    });
  const previewStatus: OperationalDrawerContribution['preview']['status'] =
    planRunReadiness.status === 'ready' && !selectionRecoveryBlocked ? 'ready' : 'blocked';
  return { canPreviewExecutionPlan, problems, previewStatus };
}

function resolveActiveDrawerRunId({
  activeRunId,
  observedRun,
}: Pick<BuildCanvasOperationalDrawerContributionArgs, 'activeRunId' | 'observedRun'>):
  string | null {
  if (observedRun == null || observedRun.status === 'unknown') return activeRunId;
  if (activeRunId != null && activeRunId !== observedRun.runId) return activeRunId;
  return isActiveRunStatus(observedRun.status) ? observedRun.runId : null;
}

function buildReadinessProblems({
  blockers,
  canPreviewExecutionPlan,
  planRunReadiness,
  labelBlocker,
  copy,
  onPreviewExecutionPlan,
  onReviewPreviewOutput,
  canPlan,
}: Readonly<{
  blockers: readonly PlanRunReadinessBlocker[];
  canPreviewExecutionPlan: boolean;
  planRunReadiness: PlanRunReadinessReadModel;
  labelBlocker: (blocker: PlanRunReadinessBlocker) => string;
  copy: CanvasViewCopy;
  onPreviewExecutionPlan: () => void;
  onReviewPreviewOutput?: () => void;
  canPlan: boolean;
}>): readonly OperationalDrawerProblem[] {
  if (planRunReadiness.status === 'ready') {
    return [];
  }

  const candidateRecovery =
    canPlan && planRunReadiness.diagnostic?.outputCandidates != null
      ? onReviewPreviewOutput
      : undefined;
  return blockers.map((blocker) =>
    resolveReadinessProblem({
      blocker,
      planRunReadiness,
      labelBlocker,
      copy,
      recover: candidateRecovery,
      preview: canPreviewExecutionPlan ? onPreviewExecutionPlan : undefined,
    })
  );
}

function buildCanvasOperationalDrawerCopy(
  copy: CanvasViewCopy
): OperationalDrawerContribution['copy'] {
  return {
    problemsAriaLabel: copy.operationalDrawerProblemsAriaLabel,
    noProblemsMessage: copy.operationalDrawerNoProblemsMessage,
    previewAction: copy.operationalDrawerPreviewAction,
    dataAriaLabel: copy.operationalDrawerDataAriaLabel,
    dataIdleMessage: copy.operationalDrawerDataIdleMessage,
    dataLoadingTemplate: copy.operationalDrawerDataLoadingTemplate,
    dataEmptyTemplate: copy.operationalDrawerDataEmptyTemplate,
    dataConnectionNotFoundTemplate: copy.operationalDrawerDataConnectionNotFoundTemplate,
    dataSourceObjectNotFoundTemplate: copy.operationalDrawerDataSourceObjectNotFoundTemplate,
    dataUnavailableTemplate: copy.operationalDrawerDataUnavailableTemplate,
    dataUnknownErrorTemplate: copy.operationalDrawerDataUnknownErrorTemplate,
    dataCaptionTemplate: copy.operationalDrawerDataCaptionTemplate,
    dataNullValue: copy.operationalDrawerDataNullValue,
    dataRefreshAction: copy.operationalDrawerDataRefreshAction,
    dataQueriedAtLabel: copy.operationalDrawerDataQueriedAtLabel,
    dataBoundedLiveTemplate: copy.operationalDrawerDataBoundedLiveTemplate,
    tabsAriaLabel: copy.operationalDrawerTabsAriaLabel,
    severity: {
      info: copy.operationalDrawerInfoSeverity,
      warning: copy.operationalDrawerWarningSeverity,
      error: copy.operationalDrawerErrorSeverity,
    },
  };
}

function buildCanvasOperationalDrawerTabs({
  allowData,
  dataSampleTabs = [],
  operationDataTab,
  sqlTabs = [],
}: Pick<
  BuildCanvasOperationalDrawerContributionArgs,
  'allowData' | 'dataSampleTabs' | 'operationDataTab' | 'sqlTabs'
>): readonly OperationalDrawerTab[] {
  if (!allowData) return [];
  const samples = dataSampleTabs.map((tab) => ({
    id: tab.id,
    label: tab.dataSample.status === 'idle' ? tab.id : tab.dataSample.nodeName,
    count: null,
    dataSample: tab.dataSample,
    onRefresh: tab.onRefresh,
  }));
  const data = operationDataTab == null ? samples : [operationDataTab, ...samples];
  return [...data, ...sqlTabs];
}

function resolveDrawerReadinessBlockers(
  readiness: PlanRunReadinessReadModel
): readonly PlanRunReadinessBlocker[] {
  if (readiness.status === 'ready') return [];
  return readiness.blockers.length > 0 ? readiness.blockers : ['plan_integrity'];
}

function resolveDrawerRunStatus(
  activeRunId: string | null,
  canStartRun: boolean
): OperationalDrawerContribution['runs']['status'] {
  if (activeRunId != null) return 'active';
  return canStartRun ? 'ready' : 'blocked';
}
