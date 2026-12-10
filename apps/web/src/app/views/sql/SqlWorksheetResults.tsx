/** Present SQL results and visible status through the existing grid. */
import type { WorkspaceSqlExecution, WorkspaceSqlResult } from '@dvt/contracts';
import { OperationalDrawerDataTable } from '../../components/shell/OperationalDrawerDataTable';
import type { SqlWorksheetFailure } from '../../ports/sqlWorksheet';
import { SqlWorksheetExecutionDetails } from './SqlWorksheetExecutionDetails';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import styles from './SqlWorksheetOutput.module.css';

function SqlWorksheetResultBody({
  execution,
  result,
  copy,
}: Readonly<{
  execution: WorkspaceSqlExecution;
  result: WorkspaceSqlResult | null;
  copy: SqlWorksheetCopy;
}>): JSX.Element | null {
  if (execution.status === 'failed') {
    return (
      <p role="alert" className={styles.error}>
        {execution.error.message}
      </p>
    );
  }
  if (result == null) return null;
  return (
    <OperationalDrawerDataTable
      caption={copy.results}
      nullValueLabel={copy.nullValue}
      columns={result.columns}
      rows={result.rows}
      truncated={execution.truncated}
    />
  );
}

export function SqlWorksheetResults({
  execution,
  result,
  busy,
  stale,
  failure,
  copy,
  detailsLocale,
}: Readonly<{
  execution: WorkspaceSqlExecution | null;
  result: WorkspaceSqlResult | null;
  busy: boolean;
  stale: boolean;
  failure: SqlWorksheetFailure | null;
  copy: SqlWorksheetCopy;
  detailsLocale?: string;
}>): JSX.Element {
  return (
    <section
      className={styles.results}
      aria-label={copy.results}
      aria-busy={busy}
      data-slot="sql-worksheet-results"
    >
      {execution != null && detailsLocale != null ? (
        <div className={styles.resultActions}>
          <SqlWorksheetExecutionDetails
            key={execution.executionId}
            execution={execution}
            hasResult={result != null}
            copy={copy}
            locale={detailsLocale}
          />
        </div>
      ) : null}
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
      {execution == null ? null : (
        <SqlWorksheetResultBody execution={execution} result={result} copy={copy} />
      )}
    </section>
  );
}
