/** Render the worksheet document strip and its activity and layout actions. */
import { useContext, useLayoutEffect, useRef } from 'react';
import type { WorksheetTabs } from './useSqlWorksheetTabs';
import { useDocumentTabStrip } from '../../components/shell/useDocumentTabStrip';
import { useWorksheetClose } from './WorksheetCloseGuard';
import { createPortal } from 'react-dom';
import {
  DocumentForeground,
  SqlTabHost,
  WorkbenchActivation,
} from '../../components/shell/workbenchContext';
import {
  Ellipsis,
  Undo2,
  ChartNoAxesColumn,
  CodeXml,
  Columns2,
  History,
  PanelTop,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../../components/ui/dropdown-menu';
import { Button } from '../../components/ui/button';
import { TabsList, TabsTrigger } from '../../components/ui/tabs';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import {
  canSplitSqlWorksheet,
  type SqlWorksheetLayoutAction,
  type SqlWorksheetTab,
} from './sqlWorksheetLayout';
import styles from './SqlWorksheet.module.css';
import outputStyles from './SqlWorksheetOutput.module.css';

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

type ToolsProps = Readonly<{ tabs: WorksheetTabs; copy: SqlWorksheetCopy }>;

function WorksheetTabActions({ tabs, copy }: ToolsProps): JSX.Element {
  const { dispatch, layout } = tabs;
  const activate = useContext(WorkbenchActivation);
  const canJoin = layout.editors.length > 1 && layout.editors.includes(layout.active ?? '');
  const editorActions = [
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
  ] as const;
  const activities = [
    { icon: History, label: copy.historyTab, action: { type: 'open', id: 'history' } },
    { icon: ChartNoAxesColumn, label: copy.metrics, action: { type: 'open', id: 'metrics' } },
  ] as const;
  const run = (action: SqlWorksheetLayoutAction) => activate('sql', () => dispatch(action));
  const button = ({
    icon: Icon,
    label,
    action,
    ...options
  }: (typeof editorActions)[number] | (typeof activities)[number]) => (
    <Button
      key={label}
      type="button"
      size="icon"
      variant="ghost"
      className={outputStyles.iconControl}
      aria-label={label}
      title={label}
      onClick={() => run(action)}
      {...options}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
  return (
    <>
      <div className={styles.tabActions}>{editorActions.map(button)}</div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={styles.compactActions}
            aria-label={copy.toolbar}
            title={copy.toolbar}
          >
            <Ellipsis aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" aria-label={copy.toolbar}>
          {editorActions.map(({ icon: Icon, label, action, ...options }) => (
            <DropdownMenuItem key={label} onSelect={() => run(action)} {...options}>
              <Icon aria-hidden="true" />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {activities.map(button)}
    </>
  );
}

function firstAvailableTool(tools: HTMLElement | null): HTMLButtonElement | undefined {
  return Array.from(
    tools?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []
  ).find((button) => button.getClientRects().length > 0);
}

export function SqlWorksheetTabs({ tabs, copy }: ToolsProps): JSX.Element {
  const { tabs: host, tools } = useContext(SqlTabHost);
  const focusAfterClose = useRef(false);
  const close = useWorksheetClose(copy, (id) => {
    focusAfterClose.current = true;
    tabs.dispatch({ type: 'close', id });
  });
  const { layout } = tabs;
  const foreground = useContext(DocumentForeground);
  const bar = useDocumentTabStrip(layout.active, layout.tabs.length, foreground, host);

  useLayoutEffect(() => {
    if (!focusAfterClose.current) return;
    focusAfterClose.current = false;
    const target =
      bar.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]') ??
      firstAvailableTool(tools);
    target?.focus();
  }, [layout, tools, bar]);

  const activate = useContext(WorkbenchActivation);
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
      {tools && createPortal(<WorksheetTabActions tabs={tabs} copy={copy} />, tools)}
    </div>
  );
  return host ? createPortal(strip, host) : strip;
}
