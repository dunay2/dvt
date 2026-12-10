/** Output tabs share the scoped execution receipts. */
import { PanelBottomClose } from 'lucide-react';
import { Button } from '../../components/ui/button';
import {
  SqlWorksheetOutputActions,
  SqlWorksheetOutputContent,
  type SqlWorksheetOutputProps,
} from './SqlWorksheetOutputContent';
import type { SqlWorksheetPanel } from './sqlWorksheet.types';
import styles from './SqlWorksheetOutput.module.css';

type Props = Omit<SqlWorksheetOutputProps, 'panel' | 'onRestore'> &
  Readonly<{
    onRestore: (executionId: string) => Promise<void>;
    panel: SqlWorksheetPanel;
    onPanelChange: (panel: SqlWorksheetPanel) => void;
  }>;

export function SqlWorksheetOutputPanel({
  state,
  history,
  canViewHistory,
  onRestore,
  panel,
  onPanelChange,
  inlineExecutionError,
  copy,
  locale,
}: Props): JSX.Element | null {
  if (panel == null) return null;
  const showingResults = panel === 'results';
  const output = { state, history, canViewHistory, panel, copy, locale };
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
          <SqlWorksheetOutputActions {...output} />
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
        {...output}
        inlineExecutionError={inlineExecutionError}
        onRestore={(id) => {
          onPanelChange('results');
          void onRestore(id);
        }}
      />
    </div>
  );
}
