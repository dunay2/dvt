/** Render and retain one editable SQL document and its execution results. */
import { useId, useRef, useState } from 'react';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import { SqlWorksheetFiles } from '../code/SqlWorksheetFiles';
import { SqlWorksheetDbtReferences } from './SqlWorksheetDbtReferences';
import { SqlWorksheetHeader } from './SqlWorksheetHeader';
import { SqlWorksheetActions } from './SqlWorksheetActions';
import { SqlWorksheetWorkbench } from './SqlWorksheetWorkbench';
import { SqlWorksheetMonaco } from './SqlWorksheetMonaco';
import { SqlWorksheetOutputPanel } from './SqlWorksheetOutputPanel';
import { SqlWorksheetNotices } from './SqlWorksheetNotices';
import { SqlWorksheetRelationRepair } from './SqlWorksheetRelationRepair';
import { SqlWorksheetSelectHelp } from './SqlWorksheetSelectHelp';
import { projectSqlWorksheetSelectHelp } from './sqlWorksheetSelect';
import type { useWorkspaceSqlWorksheet } from './useWorkspaceSqlWorksheet';
import { useSqlWorksheetCatalogue } from './useSqlWorksheetCatalogue';
import { useSqlWorksheetReferences } from './useSqlWorksheetReferences';
import { SqlWorksheetConnectionAction } from './SqlWorksheetConnectionAction';
import styles from './SqlWorksheet.module.css';

type Props = Readonly<{
  scope: WorkspaceScope;
  scopeKey: string;
  workspace: ReturnType<typeof useWorkspaceSqlWorksheet>;
  visible: boolean;
  documentId?: string;
}>;

function worksheetEditorIdentity(scopeKey: string, id: string, documentId?: string) {
  if (documentId == null) return { instanceKey: scopeKey, explorerToggleId: undefined };
  return {
    instanceKey: JSON.stringify([scopeKey, documentId]),
    explorerToggleId: `sql-worksheet-explorer-${id}`,
  };
}

function SqlWorksheetEditorFeedback({
  scope,
  scopeKey,
  workspace,
  visible,
  references,
  results,
}: Pick<Props, 'scope' | 'scopeKey' | 'workspace' | 'visible'> &
  Readonly<{
    references: ReturnType<typeof useSqlWorksheetReferences>;
    results: Readonly<{ open: boolean; close: () => void }>;
  }>): JSX.Element {
  const { worksheet, copy, locale } = workspace;
  const { state, connection } = worksheet;
  const selectHelp = worksheet.canRun ? projectSqlWorksheetSelectHelp(state, connection) : null;
  const outputVisible = [state.pending, state.execution, state.failure].some(
    (value) => value != null
  );
  return (
    <>
      {selectHelp === null ? null : (
        <SqlWorksheetSelectHelp
          key={JSON.stringify([selectHelp.connection.id, selectHelp.relation.sql])}
          {...selectHelp}
          scope={scope}
          scopeKey={scopeKey}
          copy={copy}
          onChoose={(sql) => references.editor.current?.replace({ previous: state.sql, sql })}
        />
      )}
      {results.open ? <SqlWorksheetRelationRepair {...references.recovery} copy={copy} /> : null}
      {results.open && outputVisible ? (
        <SqlWorksheetOutputPanel
          state={state}
          inlineExecutionError={selectHelp?.rejected}
          copy={copy}
          locale={locale}
          showExecutionDetails={visible}
          onClose={results.close}
        />
      ) : null}
    </>
  );
}

export function SqlWorksheetEditorPane({
  scope,
  scopeKey,
  workspace,
  visible,
  documentId,
}: Props): JSX.Element {
  const [resultsOpen, setResultsOpen] = useState(true);
  const id = useId();
  const openManager = useRef<() => void>(null);
  const { instanceKey, explorerToggleId } = worksheetEditorIdentity(scopeKey, id, documentId);
  const { worksheet, connections, copy, locale } = workspace;
  const { state, connection } = worksheet;
  const explorerOpen = useUiLayoutStore((store) => store.canvasExplorer.mode === 'expanded');
  const dispatchExplorer = useUiLayoutStore((store) => store.dispatchCanvasExplorer);
  const catalogue = useSqlWorksheetCatalogue(scope, connection, visible && explorerOpen);
  const references = useSqlWorksheetReferences({ scope, scopeKey }, worksheet, catalogue);

  function run(): void {
    if (!worksheet.canRun) return;
    setResultsOpen(true);
    void worksheet.execute();
  }

  return (
    <SqlWorksheetWorkbench
      visible={visible}
      explorerToggleId={explorerToggleId}
      explorer={{
        catalogue,
        scopeKey,
        enabled: connection?.type === 'postgres',
        busy: references.pending,
        onManageConnections: workspace.hasConnectionSnapshot
          ? () => openManager.current?.()
          : undefined,
        onReference: (reference) => void references.insert(reference),
        copy,
      }}
    >
      <SqlWorksheetHeader
        controls={{
          copy,
          connections,
          connectionId: state.connectionId,
          onConnectionChange: worksheet.setConnection,
          connectionAction: workspace.hasConnectionSnapshot && (
            <SqlWorksheetConnectionAction
              key={instanceKey}
              openManager={openManager}
              addLabel={copy.addConnection.replace('{environment}', () => scope.environmentId)}
              hasPostgres={connections.some((item) => item.type === 'postgres')}
              onConnectionCreated={worksheet.setConnection}
            />
          ),
          busy: state.pending != null,
          canRun: worksheet.canRun,
          limit: state.limit,
          onLimitChange: worksheet.setLimit,
          onRun: run,
          explorerOpen,
          explorerToggleId,
          onToggleExplorer: () => dispatchExplorer({ type: 'toggle' }),
        }}
        actions={
          <>
            <SqlWorksheetDbtReferences
              project={catalogue.fileProject}
              insert={(sql) => references.editor.current?.insert(sql)}
            />
            <SqlWorksheetActions
              draftSavedAt={workspace.savedAt}
              locale={locale}
              conversion={{
                scope,
                sql: state.sql,
                connection,
                record: catalogue.record,
                refreshRecord: catalogue.refreshRecord,
                insertions: state.insertions,
              }}
              copy={copy}
            />
          </>
        }
        connectionError={workspace.connectionError}
        onRetryConnections={workspace.retryConnections}
      />
      <SqlWorksheetNotices
        denied={!worksheet.canExecute}
        tooLong={worksheet.tooLong}
        connectionMissing={state.connectionId != null && connection == null}
        insertionPending={references.pending}
        insertionFailed={references.failed}
        copy={copy}
      />
      <SqlWorksheetMonaco
        ref={references.editor}
        draftAddress={workspace.address}
        scopeKey={instanceKey}
        dragScopeKey={scopeKey}
        sql={state.sql}
        onChange={worksheet.setSql}
        onRun={run}
        onReference={(reference) => void references.insert(reference)}
        copy={copy}
      />
      <SqlWorksheetEditorFeedback
        scope={scope}
        scopeKey={scopeKey}
        workspace={workspace}
        visible={visible}
        references={references}
        results={{ open: resultsOpen, close: () => setResultsOpen(false) }}
      />
      <div className={styles.fileDock} data-slot="sql-worksheet-file-dock">
        <SqlWorksheetFiles scope={scope} sql={state.sql} onSqlChange={worksheet.setSql} />
      </div>
    </SqlWorksheetWorkbench>
  );
}
