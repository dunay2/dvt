/**
 * Owned concern: compose run detail tabs and show the retained runtime snapshot.
 */
import { ArrowLeft, ChevronRight, LayoutDashboard } from 'lucide-react';
import { Link } from 'react-router';
import type { ReactNode } from 'react';

import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { RunTableIdentity } from './RunTableIdentity';
import styles from './RunDetail.module.css';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import {
  routeWorkbenchTabListClassName,
  routeWorkbenchTabTriggerClassName,
} from '../../components/workbench/RouteWorkbenchFrame';
import { WorkbenchStateFrame } from '../../components/workbench/state/WorkbenchStates';
import type { MaterializationEvidence, RunSnapshot } from '../../ports/runs';
import type { RunWorkspaceViewModel } from '../../services/runs/runWorkspaceModel';
import { RunDiagnosticsTab } from './RunDiagnosticsTab';
import { RunProvenancePanels } from './RunProvenancePanels';
import { RunItineraryCard } from './RunItineraryCard';
import { RunResultPanel } from './RunResultPanel';
import { RunExecutedModels } from './RunExecutedModels';
import { useRunListOrigin } from './runListOrigin';
import { runModelsHref, useRunDetailTabPosition } from './runDetailNavigation';
import { useRunStatesCopy } from './runStatesCopy';
import { formatRunDuration, getRunStatusTone, isKnownRunField } from './runStatesModel';
import type { RunControlCommandController } from './useRunControlCommands';

type RunWorkspaceStateProps = {
  workspace: RunWorkspaceViewModel;
  onRetryEventFeed?: () => void;
  runControls?: RunControlCommandController;
  publicationRows?: (nodeId: string) => ReactNode;
};

function deriveMaterializationEvidence(
  workspace: RunWorkspaceViewModel
): MaterializationEvidence | undefined {
  if (workspace.snapshot.status !== 'completed') {
    return undefined;
  }

  return workspace.snapshot.materialization ?? workspace.snapshot.execution?.materialization;
}

export function RunWorkspaceStateView({
  workspace,
  onRetryEventFeed,
  runControls,
  publicationRows,
}: RunWorkspaceStateProps) {
  const { copy, language: locale } = useRunStatesCopy();
  const { snapshot } = workspace;
  const { selectedTab, selectTab, canInspectResult, tabBar } = useRunDetailTabPosition(snapshot);
  if (selectedTab === 'models')
    return (
      <WorkbenchStateFrame title={copy.runsTitle} slotPrefix="runs-state" bodyClassName="p-0">
        <RunDetailHeader snapshot={snapshot} choosingModel />
        <RunExecutedModels snapshot={snapshot} />
      </WorkbenchStateFrame>
    );

  const materializationEvidence = deriveMaterializationEvidence(workspace);

  return (
    <WorkbenchStateFrame title={copy.runsTitle} slotPrefix="runs-state" bodyClassName="p-0">
      <RunDetailHeader snapshot={snapshot} />
      <Tabs
        value={selectedTab}
        onValueChange={selectTab}
        className={styles.workspace}
        data-slot="run-detail-tabs"
      >
        <div ref={tabBar} className={styles.tabs}>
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

        <TabsContent value="summary" className={styles.content}>
          <RunItineraryCard
            workspace={workspace}
            materializationEvidence={materializationEvidence}
            runControls={runControls}
          />

          <RunSnapshotDetails workspace={workspace} />
        </TabsContent>

        <TabsContent value="result" className={styles.content}>
          <RunResultPanel
            publications={snapshot.publications}
            evidence={materializationEvidence}
            durationLabel={
              materializationEvidence && formatRunDuration(materializationEvidence.durationMs)
            }
            locale={locale}
            publicationRows={publicationRows}
          />
        </TabsContent>

        <TabsContent value="provenance" className={styles.content}>
          <RunProvenancePanels workspace={workspace} />
        </TabsContent>

        <RunDiagnosticsTab workspace={workspace} onRetryEventFeed={onRetryEventFeed} />
      </Tabs>
    </WorkbenchStateFrame>
  );
}

function RunDetailHeader({
  snapshot,
  choosingModel,
}: Readonly<{ snapshot: RunSnapshot; choosingModel?: boolean }>) {
  const { copy } = useRunStatesCopy();
  const origin = useRunListOrigin();
  return (
    <header className={styles.header}>
      <Button asChild size="sm" variant="ghost">
        <Link to={origin.href} state={{ returnRunId: snapshot.runId }}>
          <ArrowLeft aria-hidden="true" />
          {origin.state ? copy.backToList : copy.allRunsAction}
        </Link>
      </Button>
      <ChevronRight className={styles.divider} aria-hidden="true" />
      <RunTableIdentity
        key={snapshot.runId}
        runId={snapshot.runId}
        heading={copy.runTitle(snapshot.runId)}
        copy={copy}
      />
      <Badge data-slot="run-detail-status" className={getRunStatusTone(snapshot.status)}>
        {copy.statusLabels[snapshot.status]}
      </Badge>
      {snapshot.substatus ? <Badge variant="outline">{snapshot.substatus}</Badge> : null}
      <div className={styles.canvas}>
        {!choosingModel && snapshot.modelSelection?.modelIds.length ? (
          <Button asChild size="sm" variant="ghost">
            <Link
              to={runModelsHref(snapshot.runId)}
              state={origin.state}
              aria-label={copy.modelLinkLabel(snapshot.runId)}
            >
              {copy.modelLink}
            </Link>
          </Button>
        ) : null}
        <Button asChild size="sm" variant="ghost">
          <Link to={`/canvas?runId=${encodeURIComponent(snapshot.runId)}`}>
            <LayoutDashboard aria-hidden="true" />
            {copy.backToCanvasAction}
          </Link>
        </Button>
      </div>
    </header>
  );
}

function RunSnapshotDetails({ workspace }: Readonly<{ workspace: RunWorkspaceViewModel }>) {
  const { copy } = useRunStatesCopy();
  const { snapshot, detailState } = workspace;
  return (
    <details className={styles.details}>
      <summary>
        {copy.runtimeSnapshotTitle}
        <span>
          {detailState === 'snapshot-plus-events'
            ? copy.snapshotTimelineBadge
            : copy.snapshotOnlyBadge}
        </span>
      </summary>
      <h3>{copy.snapshotFieldsTitle}</h3>
      <dl className={styles.identifiers}>
        <dt>{copy.planLabel}</dt>
        <dd>{isKnownRunField(snapshot.planId) ? snapshot.planId : copy.scopeUnavailable}</dd>
        {isKnownRunField(snapshot.gitSha) && (
          <>
            <dt>{copy.gitShaLabel}</dt>
            <dd>{snapshot.gitSha}</dd>
          </>
        )}
        {isKnownRunField(snapshot.hash) && (
          <>
            <dt>{copy.snapshotHashLabel}</dt>
            <dd>{snapshot.hash}</dd>
          </>
        )}
      </dl>
      <p>{copy.snapshotReadModelNote}</p>
    </details>
  );
}
