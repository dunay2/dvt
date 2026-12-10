/** Results/history disclosure over existing receipts; restoration never runs the query. */
import { PanelBottomClose, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { SqlWorksheetExecutionDetails } from './SqlWorksheetExecutionDetails';
import { SqlWorksheetResults } from './SqlWorksheetResults';
import { SqlWorksheetHistory } from './SqlWorksheetHistory';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import type { SqlWorksheetState } from './sqlWorksheetState';
import type { useSqlWorksheet } from './useSqlWorksheet';
import styles from './SqlWorksheetOutput.module.css';

export type SqlWorksheetPanel = 'results' | 'history' | null;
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
  const showingHistory = panel === 'history';
  const busy = state.pending != null;
  return (
    <div
      data-slot="sql-worksheet-output"
      data-panel={panel}
      data-fit={showingHistory || state.result == null}
      className={styles.panel}
    >
      <div className={styles.panelHeader}>
        <Button
          className={styles.tab}
          variant="ghost"
          size="sm"
          aria-pressed={panel === 'results'}
          onClick={() => onPanelChange('results')}
        >
          {copy.results}
        </Button>
        <Button
          className={styles.tab}
          variant="ghost"
          size="sm"
          aria-pressed={panel === 'history'}
          onClick={() => onPanelChange('history')}
        >
          {copy.historyTab}
        </Button>
        <div className={styles.panelActions}>
          {showingHistory && canViewHistory ? (
            <Button
              className={styles.iconControl}
              variant="ghost"
              size="sm"
              aria-label={copy.refreshHistory}
              title={copy.refreshHistory}
              disabled={history.isFetching}
              onClick={() => void history.refetch()}
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          ) : null}
          {!showingHistory && state.execution != null ? (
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
      {panel === 'results' ? (
        <SqlWorksheetResults
          execution={state.execution}
          result={state.result}
          busy={busy}
          stale={hasStaleExecution(state)}
          failure={state.failure}
          copy={copy}
        />
      ) : (
        <SqlWorksheetHistory
          executions={history.data?.pages.flatMap((page) => page.executions) ?? []}
          loading={history.isFetching}
          error={history.isError}
          busy={busy}
          canView={canViewHistory}
          hasMore={history.hasNextPage}
          onMore={() => {
            void history.fetchNextPage();
          }}
          onRestore={(id) => {
            onPanelChange('results');
            void onRestore(id);
          }}
          copy={copy}
          locale={locale}
        />
      )}
    </div>
  );
}
