/**
 * Owned concern: host Runs list query results, URL-stable table state, and
 * navigation while delegating dense row semantics to the Runs table component.
 */
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';

import { WorkbenchStateFrame } from '../../components/workbench/state/WorkbenchStates';
import type { RunSummaryItem } from '../../ports/runs';
import { RunOperationalTable } from './RunOperationalTable';
import {
  projectRunCollection,
  parseRunOperationalTableSearchParams,
  serializeRunOperationalTableSearchParams,
  type RunOperationalTableFilters,
  type RunOperationalTableSort,
} from './runOperationalTableModel';
import { useRunStatesCopy } from './runStatesCopy';
import type { RunControlCommandController } from './useRunControlCommands';
import styles from './RunOperationalTable.module.css';

type RunListStateProps = {
  runs: RunSummaryItem[];
  isLoading?: boolean;
  runControls?: RunControlCommandController;
};

export function RunListStateView({ runs, isLoading, runControls }: RunListStateProps) {
  const { copy, language } = useRunStatesCopy();
  const [searchParams, setSearchParams] = useSearchParams();
  const tableState = useMemo(
    () => parseRunOperationalTableSearchParams(searchParams),
    [searchParams]
  );
  const rows = useMemo(
    () => projectRunCollection(runs, language, tableState),
    [runs, language, tableState]
  );
  const updateTableState = (filters: RunOperationalTableFilters, sort: RunOperationalTableSort) => {
    setSearchParams(serializeRunOperationalTableSearchParams({ filters, sort }));
  };

  return (
    <WorkbenchStateFrame title={copy.runsTitle} slotPrefix="runs-state">
      <div className={styles.listContent}>
        <RunOperationalTable
          rows={rows}
          filters={tableState.filters}
          sort={tableState.sort}
          onFiltersChange={(filters) => updateTableState(filters, tableState.sort)}
          onSortChange={(sort) => updateTableState(tableState.filters, sort)}
          runControls={runControls}
          isLoading={isLoading}
        />
      </div>
    </WorkbenchStateFrame>
  );
}
