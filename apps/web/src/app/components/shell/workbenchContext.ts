import { createContext, useState, type MutableRefObject } from 'react';

type Panel = 'resourcesPanel' | 'connectionsPanel' | 'filesPanel' | 'runsPanel';
export function useExplorerSelection() {
  const files = useState('');
  const runs = useState('');
  const [selected, select] = useState<Panel>('resourcesPanel');
  return { files, runs, selected, select };
}
export const ExplorerSession = createContext<ReturnType<typeof useExplorerSelection> | null>(null);

// Standalone surfaces supply their own dock. A null host waits for the shared ref.
export const WorkbenchExplorerHost = createContext<HTMLDivElement | null | undefined>(undefined);
// The visible Explorer owns focus return for both its button and the shared divider.
export const ExplorerCollapse = createContext<MutableRefObject<(() => void) | null> | null>(null);
export const ComparisonExplorer = createContext<HTMLDivElement | null>(null);
// An activity view can own keyboard focus without supplying the shared explorer.
export const ComparisonExplorerFallback = createContext(false);
export const ModelSqlDock = createContext<Readonly<{
  side: HTMLDivElement | null;
  toggle: () => void;
}> | null>(null);
// Both panes of a split are visible. Only one owns navigation and shortcuts.
export const DocumentVisible = createContext(true);
export const DocumentForeground = createContext(true);
type SqlHeaderSlots = { tabs: HTMLDivElement | null; tools: HTMLDivElement | null };
export const SqlTabHost = createContext<SqlHeaderSlots>({ tabs: null, tools: null });
export type DocumentFamily = 'canvas' | 'sql';
export type ActivateDocument = (
  family: DocumentFamily,
  select?: () => void,
  prepare?: (accepted: () => void) => void
) => void;
export const WorkbenchActivation = createContext<ActivateDocument>((_, select) => select?.());
