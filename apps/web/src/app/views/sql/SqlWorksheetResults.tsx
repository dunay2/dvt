/** Present SQL results and visible status through the existing grid. */
import type { WorkspaceSqlExecution, WorkspaceSqlResult } from '@dvt/contracts';
import type { ReactNode } from 'react';
import type { SqlWorksheetState, WorksheetChange } from './sqlWorksheetState';
import { OperationalDrawerDataTable } from '../../components/shell/OperationalDrawerDataTable';
import type { SqlWorksheetFailure } from '../../ports/sqlWorksheet';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import styles from './SqlWorksheetOutput.module.css';

function columnLocation(execution: WorkspaceSqlExecution): string {
  if (execution.status !== 'failed' || execution.error.code !== 'undefined_column') return '';
  const span = execution.error.diagnostics?.[0];
  if (span?.startOffset == null || span.endOffset == null) return '';
  const { startOffset: start, endOffset: end } = span;
  if (start >= end || end > execution.sql.length) return '';
  const lines = execution.sql.slice(0, start).split('\n');
  return ` · ${execution.sql.slice(start, end)} (${lines.length}:${lines.at(-1)!.length + 1})`;
}

function visibleFailure(execution: WorkspaceSqlExecution | null, hidden: boolean) {
  if (hidden) return null;
  return execution?.status === 'failed' ? execution : null;
}

function SqlWorksheetResultBody({
  execution,
  result,
  copy,
  executionDetails,
  hideExecutionError,
}: Readonly<{
  execution: WorkspaceSqlExecution | null;
  result: WorkspaceSqlResult | null;
  copy: SqlWorksheetCopy;
  executionDetails?: ReactNode;
  hideExecutionError: boolean;
}>): JSX.Element | null {
  if (execution?.status === 'succeeded' && result != null) {
    return (
      <OperationalDrawerDataTable
        caption={copy.results}
        nullValueLabel={copy.nullValue}
        columns={result.columns}
        rows={result.rows}
        truncated={execution.truncated}
        toolbarActions={executionDetails}
      />
    );
  }
  const failed = visibleFailure(execution, hideExecutionError);
  return (
    <>
      {executionDetails ? <div className={styles.resultActions}>{executionDetails}</div> : null}
      {failed ? (
        <p role="alert" className={styles.error}>
          {copy.executionErrors[failed.error.code]}
          {columnLocation(failed)}
        </p>
      ) : null}
      {failed && (
        <details className={styles.message}>
          <summary>{copy.details}</summary>
          <code>
            {failed.executionId} · {failed.error.code} · {failed.error.message}
          </code>
        </details>
      )}
    </>
  );
}

function failureMessage(failure: SqlWorksheetFailure, copy: SqlWorksheetCopy) {
  if (failure === 'denied') return copy.denied;
  if (failure === 'unavailable') return copy.queryError;
  return copy.contractError;
}

function PreviousSample({
  sample,
  copy,
}: Readonly<{ sample: NonNullable<SqlWorksheetState['previousSample']>; copy: SqlWorksheetCopy }>) {
  const { execution, result } = sample;
  return (
    <>
      <p className={styles.message}>
        {copy.previousSample} · {execution.connectionName} · {execution.finishedAt} ·{' '}
        {execution.executionId}
      </p>
      <OperationalDrawerDataTable
        caption={copy.previousSample}
        nullValueLabel={copy.nullValue}
        columns={result.columns}
        rows={result.rows}
        truncated={execution.truncated}
      />
    </>
  );
}

function staleLabel(changes: readonly WorksheetChange[], copy: SqlWorksheetCopy) {
  if (!changes.length) return copy.staleResults;
  return [copy.changes, ...changes.map((key) => (key === 'sql' ? 'SQL' : copy[key]))].join(' · ');
}

export function SqlWorksheetResults({
  execution,
  result,
  busy,
  stale,
  failure,
  copy,
  executionDetails,
  inlineExecutionError,
  changes = [],
  previousSample,
  failedAttempt,
}: Readonly<{
  execution: WorkspaceSqlExecution | null;
  result: WorkspaceSqlResult | null;
  busy: boolean;
  stale: boolean;
  failure: SqlWorksheetFailure | null;
  copy: SqlWorksheetCopy;
  executionDetails?: ReactNode;
  inlineExecutionError?: boolean;
  previousSample?: SqlWorksheetState['previousSample'];
  failedAttempt?: number;
  changes?: readonly WorksheetChange[];
}>): JSX.Element {
  return (
    <section
      className={styles.results}
      aria-label={copy.results}
      aria-busy={busy}
      data-slot="sql-worksheet-results"
    >
      {failure == null ? null : (
        <p role="alert" className={styles.error}>
          {failureMessage(failure, copy)}
          {failedAttempt != null && ` · ${copy.attempt} ${failedAttempt}`}
        </p>
      )}
      {execution == null && failure == null ? (
        <p role="status" className={styles.message}>
          {busy ? copy.running : copy.emptyResults}
        </p>
      ) : null}
      {stale ? (
        <p role="status" className={styles.message}>
          {staleLabel(changes, copy)}
        </p>
      ) : null}
      <SqlWorksheetResultBody
        execution={execution}
        result={result}
        copy={copy}
        executionDetails={executionDetails}
        hideExecutionError={inlineExecutionError === true || stale}
      />
      {previousSample && <PreviousSample sample={previousSample} copy={copy} />}
    </section>
  );
}
