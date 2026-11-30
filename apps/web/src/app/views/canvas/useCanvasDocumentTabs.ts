/** Remember visited worksheets in the mounted project while the protected draft owns selection. */
import { useLayoutEffect, useState } from 'react';
import type { CanvasWorkspaceMenuContribution } from './canvasWorkspaceMenuContributionStore';
import { canvasWorkspaceTabs } from './canvasWorkspaceTabs';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';

export type CanvasDocumentNavigation = Pick<
  CanvasWorkspaceMenuContribution,
  'canvasDocuments' | 'onSelectCanvas'
> & { activeId?: string };

function useVisitedDocuments(activeId: string, select: CanvasDocumentNavigation['onSelectCanvas']) {
  const [opened, setOpened] = useState<string[]>(() => [activeId]);
  useLayoutEffect(() => {
    setOpened((ids) => (ids.includes(activeId) ? ids : [...ids, activeId]));
  }, [activeId]);
  const forget = (id: string) => {
    setOpened((current) => current.filter((openId) => openId !== id));
    if (document.activeElement?.closest('.canvas-workspace-model-tabs'))
      focusAfterCanvasNavigation('[data-workbench-navigation] [role="tab"][aria-selected="true"]');
  };
  const close = (id: string, neighbour: string) => {
    if (id === activeId) select?.(neighbour, () => forget(id));
    else forget(id);
  };
  return { opened, close };
}

export function useCanvasDocumentTabs(
  { activeId = '', canvasDocuments, onSelectCanvas }: CanvasDocumentNavigation,
  title: string,
  showCanvas: () => void,
  closeLabel: string
) {
  const { opened, close } = useVisitedDocuments(activeId, onSelectCanvas);
  const catalogue = new Map(canvasDocuments?.map((doc) => [doc.id, doc.title]));
  catalogue.set(activeId, title);
  const ids = [...new Set([...opened, activeId])].filter((id) => catalogue.has(id));
  return {
    activeKey: `canvas:${activeId}`,
    tabs: ids.map((id, index) => {
      const current = id === activeId;
      const label = catalogue.get(id)!;
      const neighbour = ids[index + 1] ?? ids[index - 1];
      return {
        key: `canvas:${id}`,
        kind: 'canvas' as const,
        ...canvasWorkspaceTabs.canvas,
        tabId: current
          ? canvasWorkspaceTabs.canvas.tabId
          : `canvas-document-tab-${encodeURIComponent(id)}`,
        label,
        unavailable: !current && onSelectCanvas == null,
        select: current ? showCanvas : () => onSelectCanvas?.(id),
        close:
          neighbour != null && onSelectCanvas != null
            ? { label: `${closeLabel}: ${label}`, action: () => close(id, neighbour) }
            : undefined,
      };
    }),
  };
}
