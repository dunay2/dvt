/** Output tabs share the scoped execution receipts. */
import { PanelBottomClose, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { SqlWorksheetExecutionDetails } from './SqlWorksheetExecutionDetails';
import { SqlWorksheetResults } from './SqlWorksheetResults';
import { SqlWorksheetHistory } from './SqlWorksheetHistory';
import { SqlWorksheetMetrics } from './SqlWorksheetMetrics';
import { readsSqlWorksheetHistory, type SqlWorksheetPanel } from './sqlWorksheet.types';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import type { SqlWorksheetState } from './sqlWorksheetState';
import type { useSqlWorksheet } from './useSqlWorksheet';
import styles from './SqlWorksheetOutput.module.css';

type HistoryReadModel = Pick<
  ReturnType<typeof useSqlWorksheet>['history'],
  'data' | 'isFetching' | 'isError' | 'hasNextPage' | 'refetch' | 'fetchNextPage'
>;
type Props = Readonly<{
  state: Omit<SqlWorksheetState, 'insertions'>;
  history: HistoryReadModel;
  canViewHistory: boolean;
  onRestore: (executionId: string) => Promise<void>;
  panel: SqlWorksheetPanel;
  onPanelChange: (panel: SqlWorksheetPanel) => void;
  copy: SqlWorksheetCopy;
  locale: string;
}>;

function hasStaleExecution({ execution, sql, connectionId, limit }: Props['state']): boolean {
  if (execution == null) return false;
  return [
    execution.sql !== sql,
    execution.connectionRef.connectionId !== connectionId,
    execution.limit !== limit,
  ].some(Boolean);
}

function SqlWorksheetOutputContent({
  state,
  history,
  canViewHistory,
  onRestore,
  panel,
  copy,
  locale,
}: Omit<Props, 'onPanelChange' | 'onRestore'> & {
  onRestore: (id: string) => void;
}): JSX.Element {
  const busy = state.pending != null;
  if (panel === 'results') {
    return (
      <SqlWorksheetResults
        execution={state.execution}
        result={state.result}
        busy={busy}
        stale={hasStaleExecution(state)}
        failure={state.failure}
        copy={copy}
      />
    );
  }
  const historyProps = {
    loading: history.isFetching,
    error: history.isError,
    busy,
    canView: canViewHistory,
    onRestore,
    copy,
    locale,
  };
  if (panel === 'metrics') {
    return (
      <SqlWorksheetMetrics executions={history.data?.pages[0]?.executions} {...historyProps} />
    );
  }
  return (
    <SqlWorksheetHistory
      executions={history.data?.pages.flatMap((page) => page.executions) ?? []}
      hasMore={history.hasNextPage}
      onMore={() => void history.fetchNextPage()}
      {...historyProps}
    />
  );
}

export function SqlWorksheetOutputPanel({
  state,
  history,
  canViewHistory,
  onRestore,
  panel,
  onPanelChange,
  copy,
  locale,
}: Props): JSX.Element | null {
  if (panel == null) return null;
  const showingResults = panel === 'results';
  const refreshLabel = panel === 'metrics' ? copy.refreshMetrics : copy.refreshHistory;
  const tabs = [
    ['results', copy.results],
    ['history', copy.historyTab],
    ['metrics', copy.metrics],
  ] as const;
  return (
    <div
      data-slot="sql-worksheet-output"
      data-panel={panel}
      data-fit={!showingResults || state.result == null}
      className={styles.panel}
    >
      <div className={styles.panelHeader}>
        {tabs.map(([id, label]) => (
          <Button
            key={id}
            className={styles.tab}
            variant="ghost"
            size="sm"
            aria-pressed={panel === id}
            onClick={() => onPanelChange(id)}
          >
            {label}
          </Button>
        ))}
        <div className={styles.panelActions}>
          {readsSqlWorksheetHistory(panel) && canViewHistory ? (
            <Button
              className={styles.iconControl}
              variant="ghost"
              size="sm"
              aria-label={refreshLabel}
              title={refreshLabel}
              disabled={history.isFetching}
              onClick={() => void history.refetch()}
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          ) : null}
          {showingResults && state.execution != null ? (
            <SqlWorksheetExecutionDetails
              key={state.execution.executionId}
              execution={state.execution}
              hasResult={state.result != null}
              copy={copy}
              locale={locale}
            />
          ) : null}
          <Button
            className={styles.iconControl}
            variant="ghost"
            size="sm"
            aria-label={copy.closePanel}
            title={copy.closePanel}
            onClick={() => onPanelChange(null)}
          >
            <PanelBottomClose aria-hidden="true" />
          </Button>
        </div>
      </div>
      <SqlWorksheetOutputContent
        state={state}
        history={history}
        canViewHistory={canViewHistory}
        panel={panel}
        onRestore={(id) => {
          onPanelChange('results');
          void onRestore(id);
        }}
        copy={copy}
        locale={locale}
      />
    </div>
  );
}
