/**
 * Owned concern: compose run detail tabs and show the retained runtime snapshot.
 */
import type { ReactNode } from 'react';

import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import {
  routeWorkbenchTabListClassName,
  routeWorkbenchTabTriggerClassName,
} from '../../components/workbench/RouteWorkbenchFrame';
import { WorkbenchStateFrame } from '../../components/workbench/state/WorkbenchStates';
import type { MaterializationEvidence, RunExecutor } from '../../ports/runs';
import type { RunWorkspaceViewModel } from '../../services/runs/runWorkspaceModel';
import { RunDiagnosticsTab } from './RunDiagnosticsTab';
import { RunProvenancePanels } from './RunProvenancePanels';
import { RunItineraryCard } from './RunItineraryCard';
import { RunResultPanel } from './RunResultPanel';
import { RunExecutedModels } from './RunExecutedModels';
import { useRunDetailTabPosition } from './runDetailNavigation';
import { useRunStatesCopy } from './runStatesCopy';
import { formatRunDuration, isKnownRunField } from './runStatesModel';
import type { RunControlCommandController } from './useRunControlCommands';

type RunWorkspaceStateProps = {
  workspace: RunWorkspaceViewModel;
  onRetryEventFeed?: () => void;
  runControls?: RunControlCommandController;
  publicationRows?: ReactNode;
};

function deriveMaterializationEvidence(
  workspace: RunWorkspaceViewModel
): MaterializationEvidence | undefined {
  if (workspace.snapshot.status !== 'completed') {
    return undefined;
  }

  return workspace.snapshot.materialization ?? workspace.snapshot.execution?.materialization;
}

function deriveExecutor(workspace: RunWorkspaceViewModel): RunExecutor | undefined {
  return workspace.snapshot.executor;
}

export function RunWorkspaceStateView({
  workspace,
  onRetryEventFeed,
  runControls,
  publicationRows,
}: RunWorkspaceStateProps) {
  const { copy, language: locale } = useRunStatesCopy();
  const { snapshot } = workspace;
  const { selectedTab, selectTab, canInspectResult, tabBar } = useRunDetailTabPosition(
    snapshot.status
  );
  if (selectedTab === 'models') return <RunExecutedModels snapshot={snapshot} />;

  const executor = deriveExecutor(workspace);
  const materializationEvidence = deriveMaterializationEvidence(workspace);

  return (
    <WorkbenchStateFrame title={copy.runTitle(snapshot.runId)} slotPrefix="runs-state">
      <Tabs
        value={selectedTab}
        onValueChange={selectTab}
        className="mx-auto w-full max-w-4xl"
        data-slot="run-detail-tabs"
      >
        <div ref={tabBar} className="overflow-x-auto pb-1">
          <TabsList
            aria-label={copy.runDetailSectionsLabel}
            className={`${routeWorkbenchTabListClassName} min-w-max`}
          >
            <TabsTrigger value="summary" className={routeWorkbenchTabTriggerClassName}>
              {copy.runSummaryTabLabel}
            </TabsTrigger>
            <TabsTrigger
              value="result"
              data-slot="run-result-tab"
              className={routeWorkbenchTabTriggerClassName}
              disabled={!canInspectResult}
            >
              {copy.runResultTabLabel}
            </TabsTrigger>
            <TabsTrigger value="provenance" className={routeWorkbenchTabTriggerClassName}>
              {copy.runProvenanceTabLabel}
            </TabsTrigger>
            <TabsTrigger
              value="diagnostics"
              className={routeWorkbenchTabTriggerClassName}
              data-slot="run-detail-diagnostics-tab"
            >
              {copy.runDiagnosticsEventsTabLabel}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="summary" className="mt-2 space-y-4">
          <RunItineraryCard
            workspace={workspace}
            executor={executor}
            materializationEvidence={materializationEvidence}
            runControls={runControls}
          />

          <RunSnapshotSummary workspace={workspace} />

          <RunSnapshotFields workspace={workspace} executor={executor} />
        </TabsContent>

        <TabsContent value="result" className="mt-2 space-y-4">
          <RunResultPanel
            publication={snapshot.publication}
            evidence={materializationEvidence}
            durationLabel={
              materializationEvidence && formatRunDuration(materializationEvidence.durationMs)
            }
            locale={locale}
            publicationRows={publicationRows}
          />
        </TabsContent>

        <TabsContent value="provenance" className="mt-2 space-y-4">
          <RunProvenancePanels workspace={workspace} />
        </TabsContent>

        <RunDiagnosticsTab workspace={workspace} onRetryEventFeed={onRetryEventFeed} />
      </Tabs>
    </WorkbenchStateFrame>
  );
}

function RunSnapshotSummary({ workspace }: Readonly<{ workspace: RunWorkspaceViewModel }>) {
  const { copy } = useRunStatesCopy();
  const { snapshot, detailState } = workspace;
  return (
    <Card className="border-slate-700 bg-slate-900 p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">{copy.runtimeSnapshotTitle}</h2>
        <Badge className="bg-blue-600">{copy.statusLabels[snapshot.status]}</Badge>
        {snapshot.substatus ? <Badge variant="outline">{snapshot.substatus}</Badge> : null}
        <Badge variant="outline">
          {detailState === 'snapshot-plus-events'
            ? copy.snapshotTimelineBadge
            : copy.snapshotOnlyBadge}
        </Badge>
      </div>

      <p className="text-sm text-slate-300">{copy.snapshotReadModelNote}</p>

      {snapshot.message ? (
        <p className="mt-3 rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200">
          {snapshot.message}
        </p>
      ) : null}
    </Card>
  );
}

function RunSnapshotFields({
  workspace,
  executor,
}: Readonly<{ workspace: RunWorkspaceViewModel; executor: RunExecutor | undefined }>) {
  const { copy, language: locale } = useRunStatesCopy();
  return (
    <Card data-slot="run-snapshot-fields-card" className="border-slate-700 bg-slate-900 p-5">
      <h3 className="mb-3 text-sm font-semibold">{copy.snapshotFieldsTitle}</h3>
      <RunFieldGrid
        fields={projectRunSnapshotFields({ workspace, executor, copy, locale })}
        className="grid gap-3 text-sm text-slate-300 md:grid-cols-2"
      />
    </Card>
  );
}

function RunFieldGrid({
  fields,
  className,
}: Readonly<{
  fields: readonly Readonly<{
    label: string;
    value: ReactNode;
    rowClassName?: string;
    valueClassName?: string;
  }>[];
  className: string;
}>) {
  return (
    <div className={className}>
      {fields.map((field) =>
        field.value === undefined ? null : (
          <div key={field.label} className={field.rowClassName}>
            <span className="text-slate-400">{field.label}</span>
            <div className={field.valueClassName}>{field.value}</div>
          </div>
        )
      )}
    </div>
  );
}

function projectRunSnapshotFields({
  workspace,
  executor,
  copy,
  locale,
}: Readonly<{
  workspace: RunWorkspaceViewModel;
  executor: RunExecutor | undefined;
  copy: ReturnType<typeof useRunStatesCopy>['copy'];
  locale: string;
}>) {
  const { snapshot } = workspace;
  const step = [snapshot.currentStepId, snapshot.execution?.activeStepId].find(isKnownRunField);
  return [
    {
      label: copy.startedLabel,
      value: snapshot.startedAt
        ? new Date(snapshot.startedAt).toLocaleString(locale)
        : copy.scopeUnavailable,
    },
    {
      label: copy.runFinishedLabel,
      value: snapshot.completedAt
        ? new Date(snapshot.completedAt).toLocaleString(locale)
        : undefined,
    },
    {
      label: copy.environmentLabel,
      value: isKnownRunField(snapshot.environment) ? snapshot.environment : undefined,
    },
    { label: copy.executorLabel, value: executor },
    {
      label: copy.durationLabel,
      value:
        snapshot.durationMs === undefined
          ? copy.scopeUnavailable
          : (snapshot.durationMs / 1000).toFixed(1) + ' s',
    },
    {
      label: copy.gitShaLabel,
      value: isKnownRunField(snapshot.gitSha) ? snapshot.gitSha : undefined,
      valueClassName: 'font-mono',
    },
    { label: copy.currentStepLabel, value: step, valueClassName: 'font-mono' },
    {
      label: copy.snapshotHashLabel,
      value: isKnownRunField(snapshot.hash) ? snapshot.hash : undefined,
      rowClassName: 'md:col-span-2',
      valueClassName: 'break-all font-mono text-xs',
    },
  ];
}
