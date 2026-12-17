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
          <p className="text-sm text-slate-300">
            {snapshot.planSummary ? copy.runItineraryNote : copy.noPlanScopeEvidence}
          </p>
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
          {snapshot.controls?.recover.available && snapshot.publication && runControls ? (
            <p className="max-w-sm text-xs text-slate-300">
              <strong>
                {snapshot.environment} · {snapshot.publication.target.schema}.
                {snapshot.publication.target.relation}
              </strong>{' '}
              {copy.repeatPublication}
            </p>
          ) : null}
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

      <div className="mt-4">
        <NodePropertyFacts
          rows={projectRunItineraryFields({ workspace, executor, materializationEvidence, copy })}
        />
      </div>
    </Card>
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
        ? copy.planCounts(summary.stepCount, summary.nodeCount)
        : copy.scopeUnavailable,
    },
    ...projectTableFacts(snapshot, materializationEvidence, copy),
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

function projectTableFacts(
  snapshot: RunWorkspaceViewModel['snapshot'],
  materializationEvidence: MaterializationEvidence | undefined,
  copy: ReturnType<typeof useRunStatesCopy>['copy']
) {
  const rows = [];
  const summary = snapshot.planSummary;
  if (summary) {
    rows.push(
      {
        label: copy.sourceTablesLabel,
        value: <code>{formatRunScopeList(summary.sourceTables, copy.scopeUnavailable)}</code>,
      },
      {
        label: copy.sinkTablesLabel,
        value: <code>{formatRunScopeList(summary.sinkTables, copy.scopeUnavailable)}</code>,
      }
    );
  }
  if (snapshot.status !== 'completed') return rows;
  const target = snapshot.publication?.target;
  const actual = target
    ? `${target.schema}.${target.relation}`
    : materializationEvidence?.sinkTable;
  if (actual) rows.push({ label: copy.dvtPublicationTargetLabel, value: <code>{actual}</code> });
  return rows;
}

function formatRunScopeList(
  values: readonly string[] | undefined,
  scopeUnavailable: string
): string {
  return values && values.length > 0 ? values.join(', ') : scopeUnavailable;
}
