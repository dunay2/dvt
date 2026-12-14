/** Own selection, close requests and focus restoration for worksheet tabs. */
import { useContext, useLayoutEffect, useRef } from 'react';
import { useDocumentTabStrip } from '../../components/shell/useDocumentTabStrip';
import { useWorksheetClose } from './WorksheetCloseGuard';
import { createPortal } from 'react-dom';
import {
  DocumentForeground,
  SqlTabHost,
  WorkbenchActivation,
} from '../../components/shell/workbenchContext';
import { X } from 'lucide-react';
import { SqlWorksheetTabActions, type WorksheetTabProps } from './SqlWorksheetTabActions';
import { Button } from '../../components/ui/button';
import { TabsList, TabsTrigger } from '../../components/ui/tabs';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import type { SqlWorksheetTab } from './sqlWorksheetLayout';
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

function firstAvailableTool(tools: HTMLElement | null): HTMLButtonElement | undefined {
  return Array.from(
    tools?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []
  ).find((button) => button.getClientRects().length > 0);
}

export function SqlWorksheetTabs({ tabs, copy }: WorksheetTabProps): JSX.Element {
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
      {tools && createPortal(<SqlWorksheetTabActions tabs={tabs} copy={copy} />, tools)}
    </div>
  );
  return host ? createPortal(strip, host) : strip;
}
