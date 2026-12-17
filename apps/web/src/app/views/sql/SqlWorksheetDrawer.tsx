import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/ui/button';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type { CanonicalNode } from '../../types/canonical';
import { useWorkspaceDbtProjectContext } from '../code/useWorkspaceDbtProjectContext';
import { SqlWorksheetRelationRepair } from './SqlWorksheetRelationRepair';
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
import { transferSqlWorksheetDraft } from './useSqlWorksheetDraft';
import { SqlDraftSavedTime } from './SqlDraftSavedTime';
import { SqlWorksheetConnectionAction } from './SqlWorksheetConnectionAction';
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
  hasConnectionSnapshot,
  retryConnections,
  copy,
  locale,
  savedAt,
  principalId,
  scope,
  scopeKey,
  catalogue,
  children,
}: ConsoleProps): JSX.Element {
  const { state } = worksheet;
  const navigate = useNavigate();
  const hasDraft = state.sql.trim().length > 0;
  function openWorksheet(): void {
    const transferred = transferSqlWorksheetDraft(scopeKey, principalId, state, () =>
      globalThis.confirm(copy.replaceWorksheetDraft)
    );
    if (transferred) void navigate('/sql');
  }
  const busy = state.pending != null;
  const showOutput = [state.pending, state.execution, state.failure].some((value) => value != null);
  const { projection: fileProject } = useWorkspaceDbtProjectContext({
    enabled: worksheet.canExecute,
    projectRoot: catalogue.projectRoot,
  });
  const { editor, insert, pending, failed, recovery } = useSqlWorksheetReferences(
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
          connectionAction: hasConnectionSnapshot && (
            <SqlWorksheetConnectionAction
              key={scopeKey}
              addLabel={copy.addConnection.replace('{environment}', () => scope.environmentId)}
              hasPostgres={connections.some((item) => item.type === 'postgres')}
              onConnectionCreated={worksheet.setConnection}
            />
          ),
          busy,
          canRun: worksheet.canRun && !pending,
          limit: state.limit,
          onLimitChange: worksheet.setLimit,
          onRun: run,
        }}
        connectionError={connectionError}
        onRetryConnections={retryConnections}
        actions={
          hasDraft && (
            <>
              {savedAt != null && (
                <SqlDraftSavedTime savedAt={savedAt} label={copy.draftSaved} locale={locale} />
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={principalId == null}
                onClick={openWorksheet}
              >
                {copy.openWorksheet}
              </Button>
            </>
          )
        }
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
      <SqlWorksheetRelationRepair {...recovery} copy={copy} />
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
