/** Owned concern: render operational diagnostics and the ordered run event feed. */
import { Badge } from '../../components/ui/badge';
import styles from './RunDetail.module.css';
import { Card } from '../../components/ui/card';
import { TabsContent } from '../../components/ui/tabs';
import type { RunDiagnostics } from '../../ports/runs';
import type { RunWorkspaceViewModel } from '../../services/runs/runWorkspaceModel';
import { RunEventFeedHealthView } from './RunEventFeedHealthView';
import { RunEventTimelineTable } from './RunEventTimelineTable';
import { useRunStatesCopy } from './runStatesCopy';
import { formatRunDuration } from './runStatesModel';

function deriveFailureDiagnostics(workspace: RunWorkspaceViewModel) {
  if (workspace.snapshot.status !== 'failed') {
    return {
      failedStepId: undefined,
      errorReason: undefined,
      failureEmittedAt: undefined,
    };
  }

  const nestedFailure = workspace.snapshot.execution?.failure;
  const failedStepId = workspace.snapshot.failedStepId ?? nestedFailure?.stepId;
  const errorReason =
    workspace.snapshot.errorReason ?? nestedFailure?.reason ?? nestedFailure?.message;
  const failureEmittedAt = nestedFailure?.failedAt;

  return {
    failedStepId,
    errorReason,
    failureEmittedAt,
  };
}

function RunDiagnosticsCard({
  diagnostics,
}: Readonly<{
  diagnostics: RunDiagnostics;
}>) {
  const { copy } = useRunStatesCopy();
  const fields = [
    [copy.diagnosticsRunIdLabel, diagnostics.runId, true],
    [copy.diagnosticsPlanIdLabel, diagnostics.planId, true],
    [copy.canonicalPlanShaLabel, diagnostics.planSha, true],
    [copy.diagnosticsStepIdLabel, diagnostics.stepId, true],
    [copy.diagnosticsAttemptIdLabel, diagnostics.attemptId, true],
    [copy.diagnosticsAdapterLabel, diagnostics.adapter, false],
    [copy.durationLabel, diagnostics.durationMs, false],
    [copy.diagnosticsStatusLabel, copy.statusLabels[diagnostics.status], false],
    [copy.diagnosticsErrorCodeLabel, diagnostics.errorCode, false],
  ] as const;

  return (
    <Card data-slot="run-diagnostics-card" className={styles.evidence}>
      <h3 className="text-sm font-semibold">{copy.diagnosticsTitle}</h3>
      <div className="grid gap-3 text-sm md:grid-cols-2">
        {fields.map(([label, value, monospace]) =>
          value === undefined ? null : (
            <div
              key={label}
              className={label === copy.canonicalPlanShaLabel ? 'md:col-span-2' : ''}
            >
              <span className="text-[var(--text-muted)]">{label}</span>
              <div className={monospace ? 'break-all font-mono text-xs' : undefined}>
                {typeof value === 'number' ? formatRunDuration(value) : value}
              </div>
            </div>
          )
        )}
      </div>

      <div className="mt-4">
        <h4 className="mb-2 text-xs font-semibold uppercase text-[var(--text-muted)]">
          {copy.diagnosticsPointersLabel}
        </h4>
        <div className="space-y-2">
          {diagnostics.pointers.map((pointer) => (
            <div key={`${pointer.kind}-${pointer.value}`} className={styles.artifact}>
              <Badge variant="outline">
                {pointer.kind === 'trace' ? copy.traceQueryLabel : copy.logQueryLabel}
              </Badge>
              <div className="mt-2 break-all font-mono text-xs">{pointer.value}</div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function RunFailureDiagnostics({ workspace }: Readonly<{ workspace: RunWorkspaceViewModel }>) {
  const { copy, language: locale } = useRunStatesCopy();
  const failureDiagnostics = deriveFailureDiagnostics(workspace);
  return (
    <>
      {' '}
      {failureDiagnostics.failedStepId ||
      failureDiagnostics.errorReason ||
      failureDiagnostics.failureEmittedAt ? (
        <Card className={styles.evidence}>
          <h3 className="text-sm font-semibold">{copy.failureDiagnosticsTitle}</h3>
          <div className="grid gap-3 text-sm md:grid-cols-2">
            {failureDiagnostics.failedStepId ? (
              <div>
                <span className="text-[var(--text-muted)]">{copy.failedStepLabel}</span>
                <div className="font-mono">{failureDiagnostics.failedStepId}</div>
              </div>
            ) : null}
            {failureDiagnostics.errorReason ? (
              <div>
                <span className="text-[var(--text-muted)]">{copy.errorReasonLabel}</span>
                <div>{failureDiagnostics.errorReason}</div>
              </div>
            ) : null}
            {failureDiagnostics.failureEmittedAt ? (
              <div>
                <span className="text-[var(--text-muted)]">{copy.failedAtLabel}</span>
                <div>{new Date(failureDiagnostics.failureEmittedAt).toLocaleString(locale)}</div>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}
    </>
  );
}

export function RunDiagnosticsTab({
  workspace,
  onRetryEventFeed,
}: Readonly<{ workspace: RunWorkspaceViewModel; onRetryEventFeed?: () => void }>): JSX.Element {
  const { copy } = useRunStatesCopy();
  const { snapshot, timeline } = workspace;
  return (
    <TabsContent value="diagnostics" className={styles.content}>
      {snapshot.diagnostics ? <RunDiagnosticsCard diagnostics={snapshot.diagnostics} /> : null}

      <RunFailureDiagnostics workspace={workspace} />

      <Card className={styles.evidence}>
        <h3 className="text-sm font-semibold">{copy.eventTimelineTitle}</h3>

        <RunEventFeedHealthView
          copy={copy.eventFeedHealth}
          health={workspace.eventFeedHealth}
          onRetry={onRetryEventFeed}
        />

        {timeline.state === 'empty' ? (
          <p className="text-sm text-[var(--text-muted)]">{copy.emptyTimeline}</p>
        ) : null}

        {timeline.state === 'available' ? <RunEventTimelineTable events={timeline.events} /> : null}
      </Card>
    </TabsContent>
  );
}
