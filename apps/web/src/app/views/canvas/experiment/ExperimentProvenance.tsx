/** Read-only provenance of the two immutable statements, after artifact verification. */
import type { CanvasPostgresExperiment, CanvasPostgresExperimentHistory } from '@dvt/contracts';
import type { ExperimentCopy } from './canvasExperimentCopy';

type Props = Readonly<{
  receipt: CanvasPostgresExperiment;
  statements: CanvasPostgresExperimentHistory['statements'];
  copy: ExperimentCopy;
}>;

function Facts({
  entries,
}: Readonly<{ entries: readonly (readonly [string, string | undefined])[] }>): JSX.Element {
  return (
    <dl className="my-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
      {entries.map(
        ([key, value]) =>
          value && (
            <div className="contents" key={key}>
              <dt className="text-(--text-muted)">{key}</dt>
              <dd className="break-all font-mono">{value}</dd>
            </div>
          )
      )}
    </dl>
  );
}

export function ExperimentProvenance({ receipt, statements, copy }: Props): JSX.Element {
  const { request, profile, observation, connectionRef, scope } = receipt;
  const snapshot = observation?.snapshot;
  return (
    <details data-slot="canvas-experiment-provenance">
      <summary className="cursor-pointer font-semibold">{copy.artifacts}</summary>
      <Facts
        entries={[
          ['ID', request.requestId],
          [copy.connection, connectionRef.connectionId],
          [copy.scope, [scope.tenantId, scope.projectId, scope.environmentId].join(' / ')],
          [
            'Substrait',
            profile.profileId + ' · ' + profile.specVersion + ' · ' + profile.specCommitSha,
          ],
          ['A → B', receipt.rule],
          ['PostgreSQL', receipt.instrumentation],
          [
            copy.budget,
            receipt.budgetMs + ' ms · ' + receipt.statementTimeoutMs + ' ms ' + copy.perStatement,
          ],
          [copy.context, observation?.contextSha256],
          [copy.snapshot, snapshot?.snapshotSha256],
          [copy.settings, snapshot?.settingsSha256],
          [copy.sources, snapshot?.sourcesSha256],
          [copy.parameters, receipt.parametersSha256],
        ]}
      />
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {(['A', 'B'] as const).map((key) => {
          const variant = receipt.variants[key];
          return (
            <section key={key} className="min-w-0" data-slot={'canvas-experiment-' + key}>
              <h4 className="font-semibold">
                {key} · {key === 'A' ? copy.original : copy.reduced}
              </h4>
              <p className="my-2 text-(--text-muted)">
                $1 = {request.limit + 1} · {copy.probe}
              </p>
              <pre className="max-h-80 overflow-auto rounded border border-(--border-subtle) p-2">
                {statements?.[key]}
              </pre>
              <Facts
                entries={[
                  ['Substrait', variant.semanticPlanSha256],
                  [copy.document, variant.document.sha256],
                  ['SQL', variant.sql.sha256],
                  [copy.statement, variant.statement.sha256],
                ]}
              />
            </section>
          );
        })}
      </div>
    </details>
  );
}
