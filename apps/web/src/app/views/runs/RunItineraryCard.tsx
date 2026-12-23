/** Owned concern: show the actual result separately from the tables declared in the preview. */
import { ArrowRight, Database, Table2 } from 'lucide-react';
import { Link } from 'react-router';
import { RunControlActions } from '../../components/runs/RunControlActions';
import { Button } from '../../components/ui/button';
import type { MaterializationEvidence, RunSnapshot } from '../../ports/runs';
import type { RunWorkspaceViewModel } from '../../services/runs/runWorkspaceModel';
import { useRunListOrigin } from './runListOrigin';
import { runResultsHref } from './runDetailNavigation';
import { useRunStatesCopy } from './runStatesCopy';
import { runSummaryFacts } from './runSummaryFacts';
import type { RunControlCommandController } from './useRunControlCommands';
import styles from './RunDetail.module.css';

type Summary = Readonly<{
  snapshot: RunSnapshot;
  evidence?: MaterializationEvidence;
}>;

export function RunItineraryCard({
  workspace: { snapshot },
  materializationEvidence: evidence,
  runControls,
}: Readonly<{
  workspace: RunWorkspaceViewModel;
  materializationEvidence?: MaterializationEvidence;
  runControls?: RunControlCommandController;
}>) {
  return (
    <section data-slot="run-itinerary-card" className={styles.summary}>
      <PublishedResult snapshot={snapshot} evidence={evidence} />
      {snapshot.message && <p className={styles.message}>{snapshot.message}</p>}
      <RunFacts snapshot={snapshot} evidence={evidence} />
      <PreviewTables snapshot={snapshot} />
      {runControls && <RunActions snapshot={snapshot} controls={runControls} />}
    </section>
  );
}

function PublishedResult({ snapshot, evidence }: Summary) {
  const { copy, language } = useRunStatesCopy();
  const { state } = useRunListOrigin();
  const targets = publishedTargets(snapshot, evidence);
  return targets.map(({ target, rows }, index) => (
    <div key={target} className={styles.result}>
      <Database aria-hidden="true" />
      <div className={styles.target}>
        <span>{copy.dvtPublicationTargetLabel}</span>
        <strong>{target}</strong>
      </div>
      <div className={styles.count}>
        <span>{snapshot.publications?.length ? copy.targetRowsLabel : copy.rowsWrittenLabel}</span>
        <strong>{rows.toLocaleString(language)}</strong>
      </div>
      {index === 0 ? (
        <Button size="sm" variant="outline" asChild>
          <Link state={state} to={runResultsHref(snapshot.runId)}>
            {copy.resultsLink}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
    </div>
  ));
}

function publishedTargets(snapshot: RunSnapshot, evidence?: MaterializationEvidence) {
  if (snapshot.publications?.length)
    return snapshot.publications.map(({ target, rowsInTarget }) => ({
      target: `${target.schema}.${target.relation}`,
      rows: rowsInTarget,
    }));
  if (snapshot.status !== 'completed' || !evidence) return [];
  return [{ target: evidence.sinkTable, rows: evidence.rowsWritten }];
}

function RunFacts({ snapshot, evidence }: Summary) {
  const fields = runSummaryFacts(snapshot, evidence, useRunStatesCopy());
  return (
    <dl data-slot="run-snapshot-fields-card" className={styles.facts}>
      {fields.map(
        ([label, value]) =>
          value && (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          )
      )}
    </dl>
  );
}

function PreviewTables({ snapshot }: Summary) {
  const { copy } = useRunStatesCopy();
  const plan = snapshot.planSummary;
  return (
    <section className={styles.itinerary}>
      <h2>{copy.runItineraryTitle}</h2>
      <p>{plan ? copy.runItineraryNote : copy.noPlanScopeEvidence}</p>
      {plan && (
        <div className={styles.flow}>
          <TableGroup label={copy.sourceTablesLabel} names={plan.sourceTables} />
          <ArrowRight aria-hidden="true" />
          <TableGroup label={copy.sinkTablesLabel} names={plan.sinkTables} />
        </div>
      )}
    </section>
  );
}

function TableGroup({ label, names }: Readonly<{ label: string; names?: readonly string[] }>) {
  const { copy } = useRunStatesCopy();
  const references = new Map<string, number>();
  for (const name of names ?? []) references.set(name, (references.get(name) ?? 0) + 1);
  return (
    <div className={styles.tables}>
      <h3>{label}</h3>
      {references.size === 0 && <p>{copy.scopeUnavailable}</p>}
      {Array.from(references, ([name, count]) => (
        <div key={name}>
          <Table2 aria-hidden="true" />
          <code>{name}</code>
          {count > 1 && (
            <span title={copy.tableReferences(count)}>
              <span aria-hidden="true">×{count}</span>
              <span className="sr-only">{copy.tableReferences(count)}</span>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function RunActions({
  snapshot,
  controls,
}: Readonly<{ snapshot: RunSnapshot; controls: RunControlCommandController }>) {
  const { copy } = useRunStatesCopy();
  if (!snapshot.controls) return null;
  const targets =
    snapshot.planSummary?.sinkTables ?? publishedTargets(snapshot).map((item) => item.target);
  return (
    <div className={styles.actions}>
      {snapshot.controls.recover.available && targets.length > 0 && (
        <p>
          <strong>
            {snapshot.environment} · {targets.join(', ')}
          </strong>{' '}
          {copy.repeatPublication}
        </p>
      )}
      <RunControlActions
        runId={snapshot.runId}
        availability={snapshot.controls}
        activity={controls.activity}
        outcome={controls.outcome}
        failure={controls.failure}
        onCancel={() => controls.cancelRun(snapshot.runId)}
        onRecover={() => controls.recoverRun(snapshot.runId)}
        compact={false}
      />
    </div>
  );
}
