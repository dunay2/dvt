/** Present SQL results and visible status through the existing grid. */
import type { WorkspaceSqlExecution, WorkspaceSqlResult } from '@dvt/contracts';
import type { ReactNode } from 'react';
import { OperationalDrawerDataTable } from '../../components/shell/OperationalDrawerDataTable';
import type { SqlWorksheetFailure } from '../../ports/sqlWorksheet';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import styles from './SqlWorksheetOutput.module.css';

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
  return (
    <>
      {executionDetails ? <div className={styles.resultActions}>{executionDetails}</div> : null}
      {execution?.status === 'failed' && !hideExecutionError ? (
        <p role="alert" className={styles.error}>
          {execution.error.code === 'sql_invalid' ? copy.invalidSelect : execution.error.message}
        </p>
      ) : null}
    </>
  );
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
}: Readonly<{
  execution: WorkspaceSqlExecution | null;
  result: WorkspaceSqlResult | null;
  busy: boolean;
  stale: boolean;
  failure: SqlWorksheetFailure | null;
  copy: SqlWorksheetCopy;
  executionDetails?: ReactNode;
  inlineExecutionError?: boolean;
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
          {failure === 'denied' ? copy.denied : copy.queryError}
        </p>
      )}
      {execution == null && failure == null ? (
        <p role="status" className={styles.message}>
          {busy ? copy.running : copy.emptyResults}
        </p>
      ) : null}
      {stale ? (
        <p role="status" className={styles.message}>
          {copy.staleResults}
        </p>
      ) : null}
      <SqlWorksheetResultBody
        execution={execution}
        result={result}
        copy={copy}
        executionDetails={executionDetails}
        hideExecutionError={inlineExecutionError === true || stale}
      />
    </section>
  );
}
