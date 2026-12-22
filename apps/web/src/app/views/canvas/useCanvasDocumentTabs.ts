/** Project the saved catalogue and apply explicit close gestures to the mounted tab strip. */
import { WorkbenchActivation } from '../../components/shell/workbenchContext';
import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { useCanvasTabSwitch, type CanvasDocumentNavigation } from './useCanvasTabSwitch';
export type { CanvasDocumentNavigation } from './useCanvasTabSwitch';
import { useOptionalShellFeedback } from '../../services/AppServicesContext';
import { canvasWorkspaceTabs } from './canvasWorkspaceTabs';
import { canvasViewCopy } from './copy';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';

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
  { open, pending, defer, onSelectCanvas }: ReturnType<typeof useCanvasTabSwitch>,
  show: () => void
) {
  if (pending && !onSelectCanvas) return { select: () => defer(id) };
  if (current) return { select: show };
  return {
    unavailable: onSelectCanvas == null,
    select: () => open(id),
    prepare: (accepted: () => void) => onSelectCanvas?.(id, accepted),
  };
}

type FlowTarget = Readonly<{
  select: () => void;
  prepare?: (accepted: () => void) => void;
}>;

export function useDocumentEntry(foreground: boolean) {
  const activate = useContext(WorkbenchActivation);
  return ({ select, prepare }: FlowTarget): void => {
    if (!foreground && prepare) activate('canvas', undefined, prepare);
    else activate('canvas', select);
  };
}

export function useProjectFlowSession(
  navigation: CanvasDocumentNavigation,
  show: () => void,
  foreground: boolean
) {
  const selection = useCanvasTabSwitch(navigation, foreground);
  const enter = useDocumentEntry(foreground);
  const { activeId, canvasDocuments } = navigation;
  const entries =
    canvasDocuments?.map(({ id, title }) => {
      const current = id === activeId;
      const target = documentSelection(id, current, selection, show);
      return { id, title, current, disabled: target.unavailable, open: () => enter(target) };
    }) ?? [];
  return { activeId, selection, entries };
}

export const ProjectFlows = createContext<ReturnType<typeof useProjectFlowSession> | null>(null);

export function useCanvasDocumentTabs(
  navigation: CanvasDocumentNavigation,
  title: string,
  showCanvas: () => void,
  closeLabel: string
) {
  const { activeId = '', onSelectCanvas } = navigation;
  const { hidden, close } = useHiddenDocuments(activeId, onSelectCanvas);
  const shared = useContext(ProjectFlows);
  const local = useCanvasTabSwitch(navigation);
  const selection = shared?.activeId === activeId ? shared.selection : local;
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
        ...documentSelection(id, current, selection, showCanvas),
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
