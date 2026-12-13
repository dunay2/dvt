/** Render the worksheet document strip and its activity and layout actions. */
import { useContext, useLayoutEffect, useReducer, useRef } from 'react';
import { readWorksheetLayout, retainWorksheetLayout } from './sqlWorksheetDraftStore';
import { useWorksheetClose } from './WorksheetCloseGuard';
import { createPortal } from 'react-dom';
import {
  DocumentForeground,
  SqlTabHost,
  WorkbenchActivation,
} from '../../components/shell/workbenchContext';
import {
  Plus,
  Undo2,
  ChartNoAxesColumn,
  CodeXml,
  Columns2,
  History,
  PanelTop,
  X,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { TabsList, TabsTrigger } from '../../components/ui/tabs';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import {
  canSplitSqlWorksheet,
  configureSqlWorksheetLayout,
  type SqlWorksheetTab,
} from './sqlWorksheetLayout';
import styles from './SqlWorksheet.module.css';
import outputStyles from './SqlWorksheetOutput.module.css';

const revokeHistory = { type: 'revokeHistory' } as const;

export function useSqlWorksheetTabs(
  scopeKey: string,
  principalId: string | null,
  canViewHistory: boolean
) {
  const [retained, dispatch] = useReducer(
    configureSqlWorksheetLayout,
    scopeKey,
    readWorksheetLayout
  );
  const layout = canViewHistory ? retained : configureSqlWorksheetLayout(retained, revokeHistory);

  useLayoutEffect(() => {
    if (!canViewHistory) dispatch(revokeHistory);
    retainWorksheetLayout(scopeKey, principalId, layout);
  }, [canViewHistory, scopeKey, principalId, layout]);

  function openExecution(executionId: string): void {
    if (canViewHistory) dispatch({ type: 'recover', executionId });
  }

  return { layout, dispatch, openExecution };
}

function tabLabel(tab: SqlWorksheetTab, copy: SqlWorksheetCopy): string {
  switch (tab.kind) {
    case 'primary':
      return copy.editorTab;
    case 'activity':
      return tab.id === 'history' ? copy.historyTab : copy.metrics;
    case 'scratch':
      return copy.scratchTab.replace('{number}', String(tab.ordinal));
    case 'recovered':
      return copy.recoveredTab.replace('{number}', String(tab.ordinal));
  }
}

type WorksheetTabs = ReturnType<typeof useSqlWorksheetTabs>;
type ToolsProps = Readonly<{ tabs: WorksheetTabs; copy: SqlWorksheetCopy }>;

function WorksheetTabActions({ tabs, copy }: ToolsProps): JSX.Element {
  const { dispatch, layout } = tabs;
  const activate = useContext(WorkbenchActivation);
  const canJoin = layout.editors.length > 1 && layout.editors.includes(layout.active ?? '');
  const actions = [
    { icon: Plus, label: copy.newSheet, action: { type: 'newSheet' } },
    {
      icon: Undo2,
      label: copy.reopenSheet,
      action: { type: 'reopen' },
      disabled: !layout.lastClosed,
    },
    { icon: CodeXml, label: copy.openEditor, action: { type: 'open', id: 'editor' } },
    {
      icon: Columns2,
      label: copy.splitEditor,
      action: { type: 'split' },
      disabled: !canSplitSqlWorksheet(layout),
    },
    { icon: PanelTop, label: copy.singleEditor, action: { type: 'join' }, disabled: !canJoin },
    { icon: History, label: copy.historyTab, action: { type: 'open', id: 'history' } },
    { icon: ChartNoAxesColumn, label: copy.metrics, action: { type: 'open', id: 'metrics' } },
  ] as const;
  return (
    <div className={styles.tabActions}>
      {actions.map(({ icon: Icon, label, action, ...options }) => (
        <Button
          key={label}
          type="button"
          size="icon"
          variant="ghost"
          className={outputStyles.iconControl}
          aria-label={label}
          title={label}
          onClick={() => activate('sql', () => dispatch(action))}
          {...options}
        >
          <Icon aria-hidden="true" />
        </Button>
      ))}
    </div>
  );
}

function useRevealWorksheetTab(
  bar: React.RefObject<HTMLDivElement>,
  foreground: boolean,
  host: HTMLDivElement | null,
  active: string | null
): void {
  useLayoutEffect(() => {
    if (!foreground || !host) return;
    bar.current
      ?.querySelector('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [bar, foreground, active, host]);
}

export function SqlWorksheetTabs({ tabs, copy }: ToolsProps): JSX.Element {
  const bar = useRef<HTMLDivElement>(null);
  const focusAfterClose = useRef(false);
  const close = useWorksheetClose(copy, (id) => {
    focusAfterClose.current = true;
    tabs.dispatch({ type: 'close', id });
  });
  const { layout } = tabs;

  useLayoutEffect(() => {
    if (!focusAfterClose.current) return;
    focusAfterClose.current = false;
    const target =
      bar.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]') ??
      bar.current?.querySelector<HTMLButtonElement>('button:not([disabled])');
    target?.focus();
  }, [layout]);

  const host = useContext(SqlTabHost);
  const foreground = useContext(DocumentForeground);
  const activate = useContext(WorkbenchActivation);
  useRevealWorksheetTab(bar, foreground, host, layout.active);
  const strip = (
    <div ref={bar} className={styles.tabBar}>
      <TabsList aria-label={copy.activityTabs} className={styles.tabList}>
        {layout.tabs.map((tab) => {
          const label = tabLabel(tab, copy);
          return (
            <div key={tab.id} className={styles.tabItem} data-active={layout.active === tab.id}>
              <TabsTrigger
                value={tab.id}
                aria-selected={foreground && layout.active === tab.id}
                asChild
                onClick={() => activate('sql')}
                onKeyDown={(event) => {
                  if (['Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(event.key))
                    activate('sql');
                }}
              >
                <Button type="button" className={outputStyles.tab} variant="ghost">
                  {label}
                </Button>
              </TabsTrigger>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className={styles.closeTab}
                aria-label={`${copy.closeExecutionTab} · ${label}`}
                title={copy.closeExecutionTab}
                onClick={() => {
                  close.request(tab.id);
                }}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          );
        })}
      </TabsList>
      {close.confirmation}
      <WorksheetTabActions tabs={tabs} copy={copy} />
    </div>
  );
  return host ? createPortal(strip, host) : strip;
}
