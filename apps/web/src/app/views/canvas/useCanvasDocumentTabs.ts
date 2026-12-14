/** Project the saved catalogue and apply explicit close gestures to the mounted tab strip. */
import { useLayoutEffect, useState } from 'react';
import { useOptionalShellFeedback } from '../../services/AppServicesContext';
import type { CanvasWorkspaceMenuContribution } from './canvasWorkspaceMenuContributionStore';
import { canvasWorkspaceTabs } from './canvasWorkspaceTabs';
import { canvasViewCopy } from './copy';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';

export type CanvasDocumentNavigation = Pick<
  CanvasWorkspaceMenuContribution,
  'canvasDocuments' | 'onSelectCanvas'
> & { activeId?: string; modelEntryPending?: boolean };

function useHiddenDocuments(activeId: string, select: CanvasDocumentNavigation['onSelectCanvas']) {
  const [hidden, setHidden] = useState<readonly string[]>([]);
  const feedback = useOptionalShellFeedback();
  useLayoutEffect(() => {
    setHidden((ids) => (ids.includes(activeId) ? ids.filter((id) => id !== activeId) : ids));
  }, [activeId]);
  const close = (id: string, title: string, neighbour: string): void => {
    const hide = (): void => {
      setHidden((current) => [...current, id]);
      feedback?.success(canvasViewCopy.canvasTabClosed, { action: 'close', title });
      if (document.activeElement?.closest('.canvas-workspace-model-tabs'))
        focusAfterCanvasNavigation(
          '[data-workbench-navigation] [role="tab"][aria-selected="true"]'
        );
    };
    if (id === activeId) select?.(neighbour, hide);
    else hide();
  };
  return { hidden, close };
}

function visibleCanvasDocuments(
  { canvasDocuments, activeId = '' }: CanvasDocumentNavigation,
  title: string,
  hidden: readonly string[]
): readonly [string, string][] {
  const catalogue = new Map(canvasDocuments?.map((doc) => [doc.id, doc.title]));
  catalogue.set(activeId, title);
  return [...catalogue].filter(([id]) => id === activeId || !hidden.includes(id));
}

// A document can be mounted while the guarded Model entry is still resolving.
function activeCanvasKey({ activeId = '', modelEntryPending }: CanvasDocumentNavigation): string {
  return modelEntryPending ? '' : `canvas:${activeId}`;
}

function documentSelection(
  id: string,
  current: boolean,
  select: CanvasDocumentNavigation['onSelectCanvas'],
  show: () => void
) {
  if (current) return { select: show };
  return {
    unavailable: select == null,
    select: () => select?.(id),
    prepare: (accepted: () => void) => select?.(id, accepted),
  };
}

export function useCanvasDocumentTabs(
  navigation: CanvasDocumentNavigation,
  title: string,
  showCanvas: () => void,
  closeLabel: string
) {
  const { activeId = '', onSelectCanvas } = navigation;
  const { hidden, close } = useHiddenDocuments(activeId, onSelectCanvas);
  const documents = visibleCanvasDocuments(navigation, title, hidden);
  return {
    activeKey: activeCanvasKey(navigation),
    tabs: documents.map(([id, label], index) => {
      const current = id === activeId;
      const neighbour = (documents[index + 1] ?? documents[index - 1])?.[0];
      return {
        key: `canvas:${id}`,
        kind: 'canvas' as const,
        ...canvasWorkspaceTabs.canvas,
        tabId: current
          ? canvasWorkspaceTabs.canvas.tabId
          : `canvas-document-tab-${encodeURIComponent(id)}`,
        label,
        ...documentSelection(id, current, onSelectCanvas, showCanvas),
        close:
          neighbour != null
            ? {
                label: `${closeLabel}: ${label}`,
                disabled: onSelectCanvas == null,
                action: () => close(id, label, neighbour),
              }
            : undefined,
      };
    }),
  };
}
