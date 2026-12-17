/** Owned concern: keep the current run list's criteria in browser history, outside shared URLs. */
import { useMemo } from 'react';
import { useLocation } from 'react-router';
import {
  parseRunOperationalTableSearchParams,
  serializeRunOperationalTableSearchParams,
  type RunOperationalTableState,
} from './runOperationalTableModel';

export function runListOrigin(table: RunOperationalTableState) {
  const runListSearch = serializeRunOperationalTableSearchParams(table).toString();
  return runListSearch ? { runListSearch } : null;
}

function readEntry(state: unknown, key: string) {
  if (state === null || typeof state !== 'object') return null;
  const value = (state as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : null;
}

export function useRunListOrigin() {
  const search = readEntry(useLocation().state, 'runListSearch') ?? '';
  return useMemo(() => {
    const table = parseRunOperationalTableSearchParams(new URLSearchParams(search));
    const state = runListOrigin(table);
    return { table, state, href: state ? '/runs?' + state.runListSearch : '/runs' };
  }, [search]);
}

export function useReturningRunId() {
  return readEntry(useLocation().state, 'returnRunId');
}
