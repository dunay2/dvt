import { RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../../components/ui/button';
import { SqlWorksheetExecutionDetails } from './SqlWorksheetExecutionDetails';
import { SqlWorksheetHistory } from './SqlWorksheetHistory';
import { SqlWorksheetMetrics } from './SqlWorksheetMetrics';
import { SqlWorksheetResults } from './SqlWorksheetResults';
import type { SqlWorksheetPanel } from './sqlWorksheet.types';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import type { SqlWorksheetState } from './sqlWorksheetState';
import type { useSqlWorksheet } from './useSqlWorksheet';
import styles from './SqlWorksheetOutput.module.css';

type HistoryReadModel = Pick<
  ReturnType<typeof useSqlWorksheet>['history'],
  'data' | 'isFetching' | 'isError' | 'hasNextPage' | 'refetch' | 'fetchNextPage'
>;

export type SqlWorksheetOutputProps = Readonly<{
  state: Omit<SqlWorksheetState, 'insertions'>;
  history: HistoryReadModel;
  canViewHistory: boolean;
  panel: NonNullable<SqlWorksheetPanel>;
  onRestore: (id: string) => void;
  copy: SqlWorksheetCopy;
  locale: string;
  inlineExecutionError?: boolean;
  showHistoryDetails?: boolean;
}>;

export type ResultProps = Pick<SqlWorksheetOutputProps, 'state' | 'copy' | 'inlineExecutionError'> &
  Readonly<{ executionDetails?: ReactNode }>;

function hasStaleExecution({
  execution,
  sql,
  connectionId,
  limit,
}: SqlWorksheetOutputProps['state']): boolean {
  if (execution == null) return false;
  return [
    execution.sql !== sql,
    execution.connectionRef.connectionId !== connectionId,
    execution.limit !== limit,
  ].some(Boolean);
}

export function SqlWorksheetResultContent({
  state,
  copy,
  inlineExecutionError,
  executionDetails,
}: ResultProps): JSX.Element {
  return (
    <SqlWorksheetResults
      execution={state.execution}
      result={state.result}
      busy={state.pending != null}
      stale={hasStaleExecution(state)}
      failure={state.failure}
      copy={copy}
      inlineExecutionError={inlineExecutionError}
      executionDetails={executionDetails}
    />
  );
}

export function SqlWorksheetOutputContent(
  props: SqlWorksheetOutputProps & Readonly<{ executionDetails?: ReactNode }>
): JSX.Element {
  const { state, history, canViewHistory, onRestore, panel, copy, locale, showHistoryDetails } =
    props;
  if (panel === 'results') return <SqlWorksheetResultContent {...props} />;
  const historyProps = {
    loading: history.isFetching,
    error: history.isError,
    busy: state.pending != null,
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
      showDetails={showHistoryDetails}
      {...historyProps}
    />
  );
}

export function SqlWorksheetOutputActions({
  state,
  history,
  canViewHistory,
  panel,
  copy,
  locale,
}: Omit<SqlWorksheetOutputProps, 'onRestore'>): JSX.Element | null {
  if (panel === 'results') {
    if (state.execution == null) return null;
    return (
      <SqlWorksheetExecutionDetails
        key={state.execution.executionId}
        execution={state.execution}
        hasResult={state.result != null}
        copy={copy}
        locale={locale}
      />
    );
  }
  if (!canViewHistory) return null;
  const label = panel === 'metrics' ? copy.refreshMetrics : copy.refreshHistory;
  return (
    <Button
      className={styles.iconControl}
      variant="ghost"
      size="sm"
      aria-label={label}
      title={label}
      disabled={history.isFetching}
      onClick={() => void history.refetch()}
    >
      <RefreshCw aria-hidden="true" />
    </Button>
  );
}
