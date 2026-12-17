/** Disclose recorded execution details without growing the results panel. */
import type { WorkspaceSqlExecution } from '@dvt/contracts';
import { Info } from 'lucide-react';
import { Fragment } from 'react';
import { Button } from '../../components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { formatSqlWorksheetDuration, type SqlWorksheetCopy } from './sqlWorksheetCopy';
import styles from './SqlWorksheetOutput.module.css';

type ExecutionDetails = Readonly<{
  execution: WorkspaceSqlExecution;
  hasResult: boolean;
  fromHistory?: boolean;
  copy: SqlWorksheetCopy;
  locale: string;
}>;

function executionFacts({ execution, hasResult, copy, locale }: ExecutionDetails) {
  return [
    [copy.status, execution.status === 'succeeded' ? copy.succeeded : copy.failed],
    [copy.connection, execution.connectionName],
    [copy.duration, formatSqlWorksheetDuration(execution.durationMs, locale)],
    ...(hasResult ? [] : [[copy.rows, String(execution.rowCount)]]),
    [copy.rowLimit, String(execution.limit)],
    [copy.startedAt, new Date(execution.startedAt).toLocaleString(locale)],
    [copy.finishedAt, new Date(execution.finishedAt).toLocaleString(locale)],
    [copy.principal, execution.principalId],
    [
      copy.connectionId,
      `${execution.connectionRef.connectionId} (${execution.connectionRef.provider})`,
    ],
    [copy.executionId, execution.executionId],
  ];
}

function showsRestoredReceipt({ execution, hasResult, fromHistory }: ExecutionDetails): boolean {
  return execution.status === 'succeeded' && !hasResult && !fromHistory;
}

export function SqlWorksheetExecutionDetails(props: ExecutionDetails): JSX.Element {
  const { execution, copy } = props;
  const historyOnly = showsRestoredReceipt(props);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          className={historyOnly ? styles.control : styles.iconControl}
          variant="ghost"
          size="sm"
          aria-label={historyOnly ? `${copy.restoredQuery}. ${copy.metadata}` : copy.metadata}
          title={historyOnly ? copy.historyRows : copy.metadata}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          <Info aria-hidden="true" />
          {historyOnly ? copy.restoredQuery : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" aria-label={copy.metadata} className={styles.metadata}>
        {historyOnly ? <p>{copy.historyRows}</p> : null}
        <dl className={styles.facts}>
          {executionFacts(props).map(([label, value]) => (
            <Fragment key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </Fragment>
          ))}
        </dl>
        {historyOnly && execution.truncated ? <p>{copy.truncated}</p> : null}
      </PopoverContent>
    </Popover>
  );
}
