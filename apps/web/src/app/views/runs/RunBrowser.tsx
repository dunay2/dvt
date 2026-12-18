/** Owned concern: keep scoped run summaries beside the active execution without fetching other snapshots. */
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';

import { Button } from '../../components/ui/button';
import type { RunSummaryItem } from '../../ports/runs';
import { adjacentRunHref } from './runDetailNavigation';
import { useRunListOrigin } from './runListOrigin';
import { projectRunCollection, type RunOperationalRow } from './runOperationalTableModel';
import { useRunStatesCopy } from './runStatesCopy';
import styles from './RunBrowser.module.css';

type RunBrowserProps = Readonly<{
  runs: readonly RunSummaryItem[];
  runId: string;
  hasDetail: boolean;
  children: ReactNode;
}>;

export function RunBrowser({ runs, runId, hasDetail, children }: RunBrowserProps) {
  const { pathname } = useLocation();
  const { copy, language } = useRunStatesCopy();
  const origin = useRunListOrigin();
  const rows = useMemo(
    () => projectRunCollection(runs, language, origin.table),
    [runs, language, origin.table]
  );
  return (
    <div className={styles.layout} data-route-document={pathname}>
      {rows.length > 0 && <RunNavigator rows={rows} runId={runId} />}
      <div key={runId} className={styles.detail}>
        {!hasDetail && (
          <Link className={styles.back} to={origin.href}>
            {copy.backToList}
          </Link>
        )}
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}

type RunChoices = Readonly<{ rows: readonly RunOperationalRow[]; runId: string }>;

function RunNavigator({ rows, runId }: RunChoices) {
  const { copy } = useRunStatesCopy();
  const { table } = useRunListOrigin();
  const filters = table.filters;
  const filtered = filters.status !== 'all' || filters.query !== '';
  const [collapsed, toggle] = useState(false);
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const title = filtered ? copy.filteredRuns : copy.runsTitle;
  return (
    <nav
      className={styles.rail}
      data-slot="run-navigator"
      aria-label={copy.changeRun}
      data-collapsed={collapsed}
    >
      <div className={styles.toolbar}>
        <span>
          {title} <small>{rows.length}</small>
        </span>
        <Button
          variant="ghost"
          size="icon"
          aria-expanded={!collapsed}
          aria-label={collapsed ? copy.expandRuns : copy.collapseRuns}
          onClick={() => toggle(!collapsed)}
        >
          <Icon aria-hidden="true" />
        </Button>
      </div>
      {!collapsed && <RunLinks rows={rows} runId={runId} />}
      <CompactRunPicker rows={rows} runId={runId} />
    </nav>
  );
}

// Route transitions make the outgoing pane inert. Restore the selected control
// only after switching runs, leaving the initial detail and tab focus alone.
function useRunSwitchFocus<T extends HTMLElement>(runId: string) {
  const ref = useRef<T>(null);
  const previous = useRef(runId);
  useEffect(() => {
    if (previous.current !== runId) ref.current?.focus({ preventScroll: true });
    previous.current = runId;
  }, [runId]);
  return ref;
}

function RunLinks({ rows, runId }: RunChoices) {
  const { copy } = useRunStatesCopy();
  const { state } = useRunListOrigin();
  const [params] = useSearchParams();
  const section = params.get('tab');
  const current = useRunSwitchFocus<HTMLAnchorElement>(runId);
  const found = rows.some((row) => row.runId === runId);
  useLayoutEffect(() => {
    current.current?.scrollIntoView?.({ block: 'nearest' });
  }, [runId, found, current]);
  return (
    <div className={styles.list}>
      {rows.map((row) => {
        const active = row.runId === runId;
        return (
          <Link
            key={row.runId}
            ref={active ? current : undefined}
            aria-current={active ? 'page' : undefined}
            to={active ? { search: params.toString() } : adjacentRunHref(row, section)}
            replace={active}
            state={state}
            preventScrollReset
          >
            <span className={styles.line}>
              <strong>{row.startedAtLabel}</strong>
              <span>{row.durationLabel}</span>
            </span>
            <span className={styles.line}>
              <span className={styles.status} data-status={row.status}>
                {copy.statusLabels[row.status]}
              </span>
              <code title={row.runId}>{row.runId}</code>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function CompactRunPicker({ rows, runId }: RunChoices) {
  const { copy } = useRunStatesCopy();
  const { state } = useRunListOrigin();
  const [params] = useSearchParams();
  const section = params.get('tab');
  const navigate = useNavigate();
  const select = useRunSwitchFocus<HTMLSelectElement>(runId);
  const found = rows.some((row) => row.runId === runId);
  return (
    <label className={styles.compact}>
      {copy.changeRun}
      <select
        ref={select}
        value={found ? runId : ''}
        onChange={(event) => {
          const next = rows.find((row) => row.runId === event.currentTarget.value);
          if (next) void navigate(adjacentRunHref(next, section), { state });
        }}
      >
        {!found && (
          <option value="" disabled>
            {runId}
          </option>
        )}
        {rows.map((row) => (
          <option key={row.runId} value={row.runId}>
            {row.startedAtLabel} · {copy.statusLabels[row.status]} · {row.runId}
          </option>
        ))}
      </select>
    </label>
  );
}
