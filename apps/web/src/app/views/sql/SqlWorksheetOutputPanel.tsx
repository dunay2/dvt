/** Keep query results beneath their editor and give activity the full worksheet height. */
import { PanelBottomClose } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { SqlWorksheetExecutionDetails } from './SqlWorksheetExecutionDetails';
import {
  SqlWorksheetOutputActions,
  SqlWorksheetOutputContent,
  SqlWorksheetResultContent,
  type ResultProps,
  type SqlWorksheetOutputProps,
} from './SqlWorksheetOutputContent';
import styles from './SqlWorksheetOutput.module.css';

export function SqlWorksheetOutputPanel({
  state,
  copy,
  locale,
  inlineExecutionError,
  showExecutionDetails,
  onClose,
}: ResultProps &
  Readonly<{ locale: string; showExecutionDetails: boolean; onClose: () => void }>): JSX.Element {
  return (
    <div
      data-slot="sql-worksheet-output"
      data-panel="results"
      data-fit={state.result == null}
      className={styles.panel}
    >
      <div className={styles.panelHeader}>
        <span className={styles.resultsHeading}>{copy.results}</span>
        <div className={styles.panelActions}>
          {showExecutionDetails && state.execution != null ? (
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
            onClick={onClose}
          >
            <PanelBottomClose aria-hidden="true" />
          </Button>
        </div>
      </div>
      <SqlWorksheetResultContent
        state={state}
        copy={copy}
        inlineExecutionError={inlineExecutionError}
      />
    </div>
  );
}

export function SqlWorksheetActivityPanel(
  props: SqlWorksheetOutputProps & Readonly<{ panel: 'history' | 'metrics' }>
): JSX.Element {
  const copy = { ...props.copy, restore: props.copy.openExecutionTab };
  const state = { ...props.state, pending: null };
  return (
    <div data-slot="sql-worksheet-output" data-panel={props.panel} className={styles.activity}>
      <div className={styles.resultActions}>
        <SqlWorksheetOutputActions {...props} />
      </div>
      <SqlWorksheetOutputContent {...props} state={state} copy={copy} showHistoryDetails />
    </div>
  );
}
