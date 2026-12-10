import { SqlWorksheetHeader } from './SqlWorksheetHeader';
import { SqlWorksheetMonaco } from './SqlWorksheetMonaco';
import { SqlWorksheetNotices } from './SqlWorksheetNotices';
import {
  SqlWorksheetOutputActions,
  SqlWorksheetOutputContent,
  type SqlWorksheetOutputProps,
} from './SqlWorksheetOutputContent';
import type { useWorkspaceSqlWorksheet } from './useWorkspaceSqlWorksheet';
import styles from './SqlWorksheet.module.css';
import outputStyles from './SqlWorksheetOutput.module.css';

type ConsoleProps = ReturnType<typeof useWorkspaceSqlWorksheet> &
  Readonly<{ scopeKey: string; onRun: () => void }>;

export function SqlWorksheetDrawerConsole({
  worksheet,
  connections,
  connectionError,
  retryConnections,
  copy,
  scopeKey,
  onRun,
}: ConsoleProps): JSX.Element {
  const { state } = worksheet;
  const busy = state.pending != null;
  return (
    <div className={`${styles.root} ${styles.drawer}`} data-slot="sql-worksheet-drawer-console">
      <SqlWorksheetHeader
        controls={{
          copy,
          connections,
          connectionId: state.connectionId,
          onConnectionChange: worksheet.setConnection,
          busy,
          canRun: worksheet.canRun,
          limit: state.limit,
          onLimitChange: worksheet.setLimit,
          onRun,
        }}
        connectionError={connectionError}
        onRetryConnections={retryConnections}
      />
      <SqlWorksheetNotices
        denied={!worksheet.canExecute}
        tooLong={worksheet.tooLong}
        connectionMissing={state.connectionId != null && worksheet.connection == null}
        copy={copy}
      />
      {state.failure != null ? (
        <p role="alert" className={styles.error}>
          {copy.queryError}
        </p>
      ) : null}
      <SqlWorksheetMonaco
        scopeKey={`canvas:${scopeKey}`}
        dragScopeKey={scopeKey}
        sql={state.sql}
        onChange={worksheet.setSql}
        onRun={onRun}
        copy={copy}
      />
    </div>
  );
}

export function SqlWorksheetDrawerOutput(props: SqlWorksheetOutputProps): JSX.Element {
  const actions = <SqlWorksheetOutputActions {...props} />;
  const showingResults = props.panel === 'results';
  return (
    <div className={outputStyles.drawerOutput} data-slot="sql-worksheet-drawer-output">
      {showingResults ? null : <div className={outputStyles.resultActions}>{actions}</div>}
      <SqlWorksheetOutputContent {...props} executionDetails={showingResults ? actions : null} />
    </div>
  );
}
