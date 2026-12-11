import type { WorkspaceSqlExecution } from '@dvt/contracts';
import { Button } from '../../components/ui/button';
import { SQL_WORKSHEET_HISTORY_PAGE_SIZE } from './sqlWorksheet.types';
import { formatSqlWorksheetDuration, type SqlWorksheetCopy } from './sqlWorksheetCopy';
import { summarizeSqlWorksheetExecutions } from './sqlWorksheetExecutionMetrics';
import styles from './SqlWorksheetMetrics.module.css';
import outputStyles from './SqlWorksheetOutput.module.css';

type Props = Readonly<{
  executions: readonly WorkspaceSqlExecution[] | undefined;
  loading: boolean;
  error: boolean;
  busy: boolean;
  canView: boolean;
  onRestore: (id: string) => void;
  copy: SqlWorksheetCopy;
  locale: string;
}>;

function SqlWorksheetMetricSummary({
  executions,
  busy,
  onRestore,
  copy,
  locale,
}: Pick<Props, 'busy' | 'onRestore' | 'copy' | 'locale'> & {
  executions: readonly WorkspaceSqlExecution[];
}): JSX.Element {
  const { count, failed, medianMs, maximumMs, slowest } =
    summarizeSqlWorksheetExecutions(executions);
  const formatDuration = (ms: number | null): string =>
    ms == null ? '—' : formatSqlWorksheetDuration(ms, locale);
  const facts = [
    [copy.metricsExecutions, count],
    [copy.metricsFailures, failed],
    [copy.metricsMedian, formatDuration(medianMs)],
    [copy.metricsMaximum, formatDuration(maximumMs)],
  ] as const;
  return (
    <>
      <p className={styles.sample}>
        {copy.metricsWindow.replace('{limit}', String(SQL_WORKSHEET_HISTORY_PAGE_SIZE))}
      </p>
      <dl className={styles.facts}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className={styles.heading}>{copy.metricsSlowest}</h3>
      {slowest.length === 0 ? <p className={styles.sample}>{copy.metricsNoSuccess}</p> : null}
      <ol className={styles.slowest}>
        {slowest.map((execution) => (
          <li
            key={execution.executionId}
            data-restorable={!busy}
            onDoubleClick={busy ? undefined : () => onRestore(execution.executionId)}
          >
            <code title={execution.sql}>{execution.sql}</code>
            <span className={styles.connection} title={execution.connectionName}>
              {execution.connectionName}
            </span>
            <meter aria-hidden="true" min={0} max={maximumMs || 1} value={execution.durationMs} />
            <span className={styles.duration}>{formatDuration(execution.durationMs)}</span>
            <Button
              className={styles.restore}
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => onRestore(execution.executionId)}
              onDoubleClick={(event) => event.stopPropagation()}
              aria-label={`${copy.restore}: ${execution.executionId}`}
            >
              {copy.restore}
            </Button>
          </li>
        ))}
      </ol>
    </>
  );
}

export function SqlWorksheetMetrics({
  executions,
  loading,
  error,
  busy,
  canView,
  onRestore,
  copy,
  locale,
}: Props): JSX.Element {
  if (!canView) return <p className={outputStyles.message}>{copy.historyDenied}</p>;
  return (
    <section
      data-slot="sql-worksheet-metrics"
      className={styles.metrics}
      aria-label={copy.metrics}
      aria-busy={loading}
    >
      {error ? <p role="alert">{copy.historyError}</p> : null}
      {executions == null && loading ? <p role="status">{copy.loading}</p> : null}
      {executions?.length === 0 ? <p className={styles.sample}>{copy.emptyHistory}</p> : null}
      {executions != null && executions.length > 0 ? (
        <SqlWorksheetMetricSummary
          executions={executions}
          busy={busy}
          onRestore={onRestore}
          copy={copy}
          locale={locale}
        />
      ) : null}
    </section>
  );
}
