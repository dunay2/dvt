/** Results/history disclosure over existing receipts; restoration never runs the query. */
import { PanelBottomClose, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button';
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
  const stale =
    state.execution != null &&
    [
      state.execution.sql !== state.sql,
      state.execution.connectionRef.connectionId !== state.connectionId,
      state.execution.limit !== state.limit,
    ].some(Boolean);
  return (
    <div data-slot="sql-worksheet-output" data-panel={panel} className={styles.panel}>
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
          {copy.history}
        </Button>
        <div className={styles.panelActions}>
          {showingHistory && canViewHistory ? (
            <Button
              className={styles.control}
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
          <Button
            className={styles.control}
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
          stale={stale}
          failure={state.failure}
          copy={copy}
          locale={locale}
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
