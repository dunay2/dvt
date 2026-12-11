/** Own navigation between worksheet activity and independent recovered documents. */
import { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { TabsList, TabsTrigger } from '../../components/ui/tabs';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import styles from './SqlWorksheet.module.css';
import outputStyles from './SqlWorksheetOutput.module.css';

type ExecutionTab = Readonly<{ id: string; executionId: string; ordinal: number }>;

export function useSqlWorksheetTabs(canViewHistory: boolean) {
  const [selected, select] = useState('editor');
  const [opened, setOpened] = useState<readonly ExecutionTab[]>([]);
  const visibleTabs = canViewHistory ? opened : [];
  const activeExecution = visibleTabs.find((tab) => tab.id === selected);
  const active = selected.startsWith('execution:') ? (activeExecution?.id ?? 'editor') : selected;

  useLayoutEffect(() => {
    if (!canViewHistory) setOpened((tabs) => (tabs.length === 0 ? tabs : []));
  }, [canViewHistory]);

  function openExecution(executionId: string): void {
    if (!canViewHistory) return;
    const id = `execution:${executionId}`;
    setOpened((tabs) => {
      if (tabs.some((tab) => tab.id === id)) return tabs;
      const ordinal = (tabs.at(-1)?.ordinal ?? 0) + 1;
      return [...tabs, { id, executionId, ordinal }];
    });
    select(id);
  }

  function closeExecution(id: string): void {
    setOpened((tabs) => tabs.filter((tab) => tab.id !== id));
    select('editor');
  }

  return { active, activeExecution, visibleTabs, select, openExecution, closeExecution };
}

export function SqlWorksheetTabs({
  tabs,
  copy,
}: Readonly<{
  tabs: ReturnType<typeof useSqlWorksheetTabs>;
  copy: SqlWorksheetCopy;
}>): JSX.Element {
  const primary = useRef<HTMLButtonElement>(null);
  const recovered = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const { activeExecution, visibleTabs, closeExecution } = tabs;
  const activeId = activeExecution?.id;
  useLayoutEffect(() => {
    if (returnFocus.current) {
      returnFocus.current = false;
      primary.current?.focus();
      return;
    }
    if (activeId != null && document.activeElement === document.body) recovered.current?.focus();
  }, [activeId]);
  return (
    <div className={styles.tabBar}>
      <TabsList aria-label={copy.activityTabs} className={styles.tabList}>
        <TabsTrigger value="editor" asChild>
          <Button ref={primary} type="button" className={outputStyles.tab} variant="ghost">
            {copy.editorTab}
          </Button>
        </TabsTrigger>
        <TabsTrigger value="history" asChild>
          <Button type="button" className={outputStyles.tab} variant="ghost">
            {copy.historyTab}
          </Button>
        </TabsTrigger>
        <TabsTrigger value="metrics" asChild>
          <Button type="button" className={outputStyles.tab} variant="ghost">
            {copy.metrics}
          </Button>
        </TabsTrigger>
        {visibleTabs.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id} asChild>
            <Button
              ref={tab.id === activeId ? recovered : undefined}
              type="button"
              className={outputStyles.tab}
              variant="ghost"
            >
              {copy.recoveredTab.replace('{number}', String(tab.ordinal))}
            </Button>
          </TabsTrigger>
        ))}
      </TabsList>
      {activeExecution == null ? null : (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className={outputStyles.iconControl}
          aria-label={copy.closeExecutionTab}
          title={copy.closeExecutionTab}
          onClick={() => {
            returnFocus.current = true;
            closeExecution(activeExecution.id);
          }}
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
