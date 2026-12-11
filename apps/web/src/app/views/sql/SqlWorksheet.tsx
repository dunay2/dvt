/** Own the scoped worksheet lifetime and compose independently bounded UI concerns. */
import { useState } from 'react';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import { SqlWorksheetHeader } from './SqlWorksheetHeader';
import { SqlWorksheetActions } from './SqlWorksheetActions';
import { SqlWorksheetWorkbench } from './SqlWorksheetWorkbench';
import { SqlWorksheetMonaco } from './SqlWorksheetMonaco';
import { SqlWorksheetOutputPanel } from './SqlWorksheetOutputPanel';
import { SqlWorksheetNotices } from './SqlWorksheetNotices';
import { SqlWorksheetSelectHelp } from './SqlWorksheetSelectHelp';
import { projectSqlWorksheetSelectHelp } from './sqlWorksheetSelect';
import {
  readsSqlWorksheetHistory,
  type SqlWorksheetDragReference,
  type SqlWorksheetPanel,
} from './sqlWorksheet.types';
import { useWorkspaceSqlWorksheet } from './useWorkspaceSqlWorksheet';
import { useSqlWorksheetCatalogue } from './useSqlWorksheetCatalogue';
import { useSqlWorksheetReferences } from './useSqlWorksheetReferences';
import { SqlWorksheetConnectionAction } from './SqlWorksheetConnectionAction';
import styles from './SqlWorksheet.module.css';

type Props = Readonly<{ scope: WorkspaceScope; scopeKey: string }>;

export function SqlWorksheet(props: Props): JSX.Element {
  const [panel, setPanel] = useState<SqlWorksheetPanel>(null);
  const {
    worksheet,
    connections,
    connectionError,
    hasConnectionSnapshot,
    retryConnections,
    copy,
    locale,
    savedAt,
  } = useWorkspaceSqlWorksheet(props.scopeKey, {
    readsHistory: readsSqlWorksheetHistory(panel),
  });
  const explorerOpen = useUiLayoutStore((state) => state.canvasExplorer.mode === 'expanded');
  const dispatchExplorer = useUiLayoutStore((state) => state.dispatchCanvasExplorer);
  const catalogue = useSqlWorksheetCatalogue(props.scope, worksheet.connection, explorerOpen);
  const references = useSqlWorksheetReferences(props, worksheet, catalogue);
  const { state, connection } = worksheet;
  const selectHelp = worksheet.canRun ? projectSqlWorksheetSelectHelp(state, connection) : null;
  const run = (): void => {
    if (!worksheet.canRun) return;
    setPanel('results');
    void worksheet.execute();
  };
  const insertReference = (value: SqlWorksheetDragReference): void => {
    void references.insert(value);
  };
  return (
    <div className={styles.root} data-slot="sql-worksheet">
      <SqlWorksheetWorkbench
        explorer={{
          catalogue,
          scopeKey: props.scopeKey,
          enabled: worksheet.connection?.type === 'postgres',
          busy: references.pending,
          onReference: insertReference,
          copy,
        }}
      >
        <SqlWorksheetHeader
          controls={{
            copy,
            connections,
            connectionId: state.connectionId,
            onConnectionChange: worksheet.setConnection,
            connectionAction: (
              <SqlWorksheetConnectionAction
                {...props}
                ready={hasConnectionSnapshot}
                connections={connections}
                label={copy.addConnection}
              />
            ),
            busy: state.pending != null,
            canRun: worksheet.canRun,
            limit: state.limit,
            onLimitChange: worksheet.setLimit,
            onRun: run,
            explorerOpen,
            onToggleExplorer: () => dispatchExplorer({ type: 'toggle' }),
          }}
          actions={
            <SqlWorksheetActions
              draftSavedAt={savedAt}
              locale={locale}
              conversion={{
                scope: props.scope,
                sql: state.sql,
                connection: worksheet.connection,
                record: catalogue.record,
                insertions: state.insertions,
              }}
              onSqlChange={worksheet.setSql}
              historyOpen={panel === 'history'}
              onToggleHistory={() => setPanel(panel === 'history' ? null : 'history')}
              copy={copy}
            />
          }
          connectionError={connectionError}
          onRetryConnections={retryConnections}
        />
        <SqlWorksheetNotices
          denied={!worksheet.canExecute}
          tooLong={worksheet.tooLong}
          connectionMissing={state.connectionId != null && worksheet.connection == null}
          insertionPending={references.pending}
          insertionFailed={references.failed}
          copy={copy}
        />
        <SqlWorksheetMonaco
          ref={references.editor}
          scopeKey={props.scopeKey}
          dragScopeKey={props.scopeKey}
          sql={state.sql}
          onChange={worksheet.setSql}
          onRun={run}
          onReference={insertReference}
          copy={copy}
        />
        {selectHelp !== null ? (
          <SqlWorksheetSelectHelp
            key={JSON.stringify([selectHelp.connection.id, selectHelp.relation.sql])}
            {...selectHelp}
            scope={props.scope}
            scopeKey={props.scopeKey}
            copy={copy}
            onChoose={(sql) => references.editor.current?.replace({ previous: state.sql, sql })}
          />
        ) : null}
        <SqlWorksheetOutputPanel
          state={state}
          history={worksheet.history}
          canViewHistory={worksheet.canViewHistory}
          onRestore={worksheet.restore}
          panel={panel}
          onPanelChange={setPanel}
          inlineExecutionError={selectHelp?.rejected}
          copy={copy}
          locale={locale}
        />
      </SqlWorksheetWorkbench>
    </div>
  );
}
