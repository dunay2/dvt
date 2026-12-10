import type { ReactNode } from 'react';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type { CanonicalNode } from '../../types/canonical';
import { useWorkspaceDbtProjectContext } from '../code/useWorkspaceDbtProjectContext';
import { SqlWorksheetHeader } from './SqlWorksheetHeader';
import { SqlWorksheetMonaco } from './SqlWorksheetMonaco';
import { SqlWorksheetNotices } from './SqlWorksheetNotices';
import {
  SqlWorksheetOutputActions,
  SqlWorksheetOutputContent,
  type SqlWorksheetOutputProps,
} from './SqlWorksheetOutputContent';
import type { useWorkspaceSqlWorksheet } from './useWorkspaceSqlWorksheet';
import { useSqlWorksheetReferences } from './useSqlWorksheetReferences';
import styles from './SqlWorksheet.module.css';
import outputStyles from './SqlWorksheetOutput.module.css';

type ConsoleProps = ReturnType<typeof useWorkspaceSqlWorksheet> &
  Readonly<{
    scope: WorkspaceScope;
    scopeKey: string;
    catalogue: Readonly<{
      canvasId: string | null;
      nodes: readonly CanonicalNode[];
      projectRoot?: string;
    }>;
    children: ReactNode;
  }>;

export function SqlWorksheetDrawerConsole({
  worksheet,
  connections,
  connectionError,
  retryConnections,
  copy,
  scope,
  scopeKey,
  catalogue,
  children,
}: ConsoleProps): JSX.Element {
  const { state } = worksheet;
  const busy = state.pending != null;
  const showOutput = [state.pending, state.execution, state.failure].some((value) => value != null);
  const { projection: fileProject } = useWorkspaceDbtProjectContext({
    enabled: worksheet.canExecute,
    projectRoot: catalogue.projectRoot,
  });
  const { editor, insert, pending, failed } = useSqlWorksheetReferences(
    { scope, scopeKey, prepareSelectOnEmpty: true },
    worksheet,
    { ...catalogue, fileProject }
  );
  const run = (): void => {
    if (!pending) void worksheet.execute();
  };
  return (
    <div className={`${styles.root} ${styles.drawer}`} data-slot="sql-worksheet-drawer-console">
      <SqlWorksheetHeader
        controls={{
          copy,
          connections,
          connectionId: state.connectionId,
          onConnectionChange: worksheet.setConnection,
          busy,
          canRun: worksheet.canRun && !pending,
          limit: state.limit,
          onLimitChange: worksheet.setLimit,
          onRun: run,
        }}
        connectionError={connectionError}
        onRetryConnections={retryConnections}
      />
      <SqlWorksheetNotices
        denied={!worksheet.canExecute}
        tooLong={worksheet.tooLong}
        connectionMissing={state.connectionId != null && worksheet.connection == null}
        insertionPending={pending}
        insertionFailed={failed}
        copy={copy}
      />
      <SqlWorksheetMonaco
        ref={editor}
        scopeKey={`canvas:${scopeKey}`}
        dragScopeKey={scopeKey}
        sql={state.sql}
        onChange={worksheet.setSql}
        onRun={run}
        onReference={(reference) => void insert(reference)}
        copy={copy}
      />
      {showOutput ? children : null}
    </div>
  );
}

export function SqlWorksheetDrawerOutput(props: SqlWorksheetOutputProps): JSX.Element {
  const actions = <SqlWorksheetOutputActions {...props} />;
  const showingResults = props.panel === 'results';
  return (
    <div
      className={outputStyles.drawerOutput}
      data-slot="sql-worksheet-drawer-output"
      data-panel={props.panel}
    >
      {showingResults ? null : <div className={outputStyles.resultActions}>{actions}</div>}
      <SqlWorksheetOutputContent {...props} executionDetails={showingResults ? actions : null} />
    </div>
  );
}
