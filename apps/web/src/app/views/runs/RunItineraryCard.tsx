/** Owned concern: show the selected run status, execution scope and navigation controls. */
import { ArrowLeft, ListChecks } from 'lucide-react';
import { Link } from 'react-router';

import { NodePropertyFacts } from '../../components/inspector/NodePropertyFacts';
import { RunControlActions } from '../../components/runs/RunControlActions';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import type {
  MaterializationEvidence,
  RunExecutor,
  RunPlanExecutionSummary,
} from '../../ports/runs';
import type { RunWorkspaceViewModel } from '../../services/runs/runWorkspaceModel';
import { useRunStatesCopy } from './runStatesCopy';
import type { RunControlCommandController } from './useRunControlCommands';

export function RunItineraryCard({
  workspace,
  executor,
  materializationEvidence,
  runControls,
}: Readonly<{
  workspace: RunWorkspaceViewModel;
  executor: RunExecutor | undefined;
  materializationEvidence: MaterializationEvidence | undefined;
  runControls?: RunControlCommandController;
}>): JSX.Element {
  const { copy } = useRunStatesCopy();
  const { snapshot } = workspace;

  return (
    <Card data-slot="run-itinerary-card" className="border-slate-700 bg-slate-900 p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">{copy.runItineraryTitle}</h2>
            <Badge className="bg-blue-600">{copy.statusLabels[snapshot.status]}</Badge>
          </div>
          <p className="text-sm text-slate-300">{copy.runItineraryNote}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={`/canvas?runId=${encodeURIComponent(snapshot.runId)}`}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              {copy.backToCanvasAction}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/runs">
              <ListChecks aria-hidden="true" className="size-4" />
              {copy.allRunsAction}
            </Link>
          </Button>
          {runControls ? (
            <RunControlActions
              runId={snapshot.runId}
              availability={snapshot.controls}
              activity={runControls.activity}
              outcome={runControls.outcome}
              failure={runControls.failure}
              onCancel={() => runControls.cancelRun(snapshot.runId)}
              onRecover={() => runControls.recoverRun(snapshot.runId)}
              compact={false}
            />
          ) : null}
        </div>
      </div>

      <RunItineraryScope
        workspace={workspace}
        executor={executor}
        materializationEvidence={materializationEvidence}
      />
    </Card>
  );
}

function RunItineraryScope({
  workspace,
  executor,
  materializationEvidence,
}: Readonly<{
  workspace: RunWorkspaceViewModel;
  executor: RunExecutor | undefined;
  materializationEvidence: MaterializationEvidence | undefined;
}>): JSX.Element {
  const { copy } = useRunStatesCopy();
  return (
    <>
      <div className="mt-4">
        <NodePropertyFacts
          rows={projectRunItineraryFields({ workspace, executor, materializationEvidence, copy })}
        />
      </div>
      {!workspace.snapshot.planSummary ? (
        <p className="mt-4 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
          {copy.noPlanScopeEvidence}
        </p>
      ) : null}
    </>
  );
}

function projectRunItineraryFields({
  workspace,
  executor,
  materializationEvidence,
  copy,
}: Readonly<{
  workspace: RunWorkspaceViewModel;
  executor: RunExecutor | undefined;
  materializationEvidence: MaterializationEvidence | undefined;
  copy: ReturnType<typeof useRunStatesCopy>['copy'];
}>) {
  const { snapshot } = workspace;
  const summary = snapshot.planSummary;
  const context = resolveRunItineraryExecutionContext({
    summary,
    executor,
    materializationEvidence,
    environment: snapshot.environment,
    unavailable: copy.scopeUnavailable,
  });
  return [
    {
      label: copy.planLabel,
      value: <code>{snapshot.planId ?? copy.scopeUnavailable}</code>,
    },
    { label: copy.executorLabel, value: context.executor },
    { label: copy.environmentLabel, value: context.environment },
    {
      label: copy.stepsLabel,
      value: summary
        ? summary.stepCount +
          ' ' +
          copy.stepsUnit +
          ' / ' +
          summary.nodeCount +
          ' ' +
          copy.nodesUnit
        : copy.scopeUnavailable,
    },
    {
      label: copy.sourceTablesLabel,
      value: <code>{formatRunScopeList(summary?.sourceTables, copy.scopeUnavailable)}</code>,
    },
    {
      label: copy.sinkTablesLabel,
      value: (
        <code>{resolveRunSinkScope(snapshot, materializationEvidence, copy.scopeUnavailable)}</code>
      ),
    },
  ];
}

function resolveRunItineraryExecutionContext({
  summary,
  executor,
  materializationEvidence,
  environment,
  unavailable,
}: Readonly<{
  summary: RunPlanExecutionSummary | undefined;
  executor: RunExecutor | undefined;
  materializationEvidence: MaterializationEvidence | undefined;
  environment: string | undefined;
  unavailable: string;
}>) {
  return {
    executor:
      [summary?.executor, executor, materializationEvidence?.executor].find(
        (value) => value != null
      ) ?? unavailable,
    environment:
      [materializationEvidence?.environmentId, environment].find((value) => value != null) ??
      unavailable,
  };
}

function resolveRunSinkScope(
  snapshot: RunWorkspaceViewModel['snapshot'],
  materializationEvidence: MaterializationEvidence | undefined,
  unavailable: string
): string {
  const published = snapshot.status === 'completed' ? snapshot.publication?.target : undefined;
  if (published != null) return `${published.schema}.${published.relation}`;
  return formatRunScopeList(
    snapshot.planSummary?.sinkTables,
    materializationEvidence?.sinkTable ?? unavailable
  );
}

function formatRunScopeList(
  values: readonly string[] | undefined,
  scopeUnavailable: string
): string {
  return values && values.length > 0 ? values.join(', ') : scopeUnavailable;
}
