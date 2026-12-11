/** Recover immutable execution SQL and metadata without replaying the query. */
import type { WorkspaceSqlExecution } from '@dvt/contracts';
import { Check, X } from 'lucide-react';
import { Fragment } from 'react';
import { Button } from '../../components/ui/button';
import { sqlHistoryCommentRanges } from './sqlHistoryCommentRanges';
import { SqlWorksheetExecutionDetails } from './SqlWorksheetExecutionDetails';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import { formatSqlWorksheetDuration, formatSqlWorksheetRowCount } from './sqlWorksheetCopy';
import styles from './SqlWorksheetOutput.module.css';

function SqlHistoryPreview({ sql }: Readonly<{ sql: string }>): JSX.Element {
  let offset = 0;
  const comments = sqlHistoryCommentRanges(sql).map(({ start, end }) => {
    const preceding = sql.slice(offset, start);
    offset = end;
    return (
      <Fragment key={start}>
        {preceding}
        <span className={styles.historySqlComment}>{sql.slice(start, end)}</span>
      </Fragment>
    );
  });
  return (
    <pre className={styles.historySql}>
      {comments}
      {sql.slice(offset)}
    </pre>
  );
}

function SqlHistoryOutcome({
  execution,
  copy,
  locale,
}: Readonly<{
  execution: WorkspaceSqlExecution;
  copy: SqlWorksheetCopy;
  locale: string;
}>): JSX.Element {
  const succeeded = execution.status === 'succeeded';
  const Icon = succeeded ? Check : X;
  return (
    <>
      <span className={styles.historyStatus} data-outcome={execution.status}>
        <Icon aria-hidden="true" />
        {succeeded ? copy.succeeded : copy.failed}
      </span>
      <span className={styles.historyFact}>
        {formatSqlWorksheetDuration(execution.durationMs, locale)}
      </span>
      {succeeded ? (
        <span
          className={styles.historyFact}
          title={execution.truncated ? copy.truncated : undefined}
        >
          {formatSqlWorksheetRowCount(execution, copy, locale)}
        </span>
      ) : null}
    </>
  );
}

function SqlWorksheetHistoryEntry({
  execution,
  busy,
  onRestore,
  copy,
  locale,
  showDetails,
}: Readonly<{
  execution: WorkspaceSqlExecution;
  busy: boolean;
  onRestore: (executionId: string) => void;
  copy: SqlWorksheetCopy;
  locale: string;
  showDetails?: boolean;
}>): JSX.Element {
  const restore = (): void => onRestore(execution.executionId);
  const executor = copy.executedBy.replace('{principal}', () => execution.principalId);
  return (
    <li
      className={styles.historyEntry}
      data-restorable={!busy}
      onDoubleClick={busy ? undefined : restore}
    >
      <div className={styles.historyHeading}>
        <strong>{execution.connectionName}</strong>
        <SqlHistoryOutcome execution={execution} copy={copy} locale={locale} />
        <span className={styles.historyExecutor} title={executor}>
          {executor}
        </span>
        <time dateTime={execution.startedAt}>
          {new Date(execution.startedAt).toLocaleString(locale)}
        </time>
        {showDetails ? (
          <SqlWorksheetExecutionDetails
            execution={execution}
            hasResult={false}
            copy={copy}
            locale={locale}
            fromHistory
          />
        ) : null}
        <Button
          className={styles.control}
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={restore}
          onDoubleClick={(event) => event.stopPropagation()}
          aria-label={`${copy.restore}: ${execution.executionId}`}
        >
          {copy.restore}
        </Button>
      </div>
      <SqlHistoryPreview sql={execution.sql} />
    </li>
  );
}

export function SqlWorksheetHistory({
  executions,
  loading,
  error,
  busy,
  canView,
  hasMore,
  onMore,
  onRestore,
  copy,
  locale,
  showDetails,
}: Readonly<{
  executions: readonly WorkspaceSqlExecution[];
  loading: boolean;
  error: boolean;
  busy: boolean;
  canView: boolean;
  hasMore: boolean;
  onMore: () => void;
  onRestore: (executionId: string) => void;
  copy: SqlWorksheetCopy;
  locale: string;
  showDetails?: boolean;
}>): JSX.Element {
  if (!canView) return <p className={styles.message}>{copy.historyDenied}</p>;
  const empty = executions.length === 0;
  return (
    <section className={styles.history} aria-label={copy.history} aria-busy={loading}>
      {error ? (
        <p role="alert" className={styles.error}>
          {copy.historyError}
        </p>
      ) : null}
      {empty && loading ? (
        <p role="status" className={styles.message}>
          {copy.loading}
        </p>
      ) : null}
      {empty && !loading && !error ? <p className={styles.message}>{copy.emptyHistory}</p> : null}
      <ol className={styles.historyList}>
        {executions.map((execution) => (
          <SqlWorksheetHistoryEntry
            key={execution.executionId}
            execution={execution}
            busy={busy}
            onRestore={onRestore}
            copy={copy}
            locale={locale}
            showDetails={showDetails}
          />
        ))}
      </ol>
      {hasMore ? (
        <div className={styles.historyPagination}>
          <Button
            className={styles.control}
            size="sm"
            variant="outline"
            onClick={onMore}
            disabled={loading}
          >
            {copy.loadMore}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
