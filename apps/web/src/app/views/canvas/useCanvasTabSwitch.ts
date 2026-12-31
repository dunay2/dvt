/**
 * Sequence clicks in one mounted workspace tab strip through SelectProjectCanvas.
 * The current guarded command is the only authority for writing a new revision.
 */
import { useCallback, useContext, useLayoutEffect, useState } from 'react';
import { DocumentForeground } from '../../components/shell/workbenchContext';
import type { CanvasWorkspaceMenuContribution } from './canvasWorkspaceMenuContributionStore';

export type CanvasDocumentNavigation = Pick<
  CanvasWorkspaceMenuContribution,
  'canvasDocuments' | 'onSelectCanvas'
> & { activeId?: string; modelEntryPending?: boolean };

type TabSwitch = Readonly<{
  destination: { readonly id: string };
  requested: string;
  phase: 'issued' | 'saving' | 'accepted';
}>;

function nextDocument(
  pending: TabSwitch,
  { activeId, canvasDocuments }: CanvasDocumentNavigation
): string | null {
  if (pending.phase !== 'accepted' || pending.destination.id !== activeId) return null;
  if (pending.requested === activeId) return null;
  return canvasDocuments?.find((doc) => doc.id === pending.requested)?.id ?? null;
}

function useTabSwitch(onSelectCanvas: CanvasDocumentNavigation['onSelectCanvas']) {
  const [pending, setPending] = useState<TabSwitch | null>(null);
  const open = useCallback(
    (id: string) => {
      if (!onSelectCanvas) return;
      const destination = { id };
      setPending({ destination, requested: id, phase: 'issued' });
      onSelectCanvas(id, () =>
        setPending((current) =>
          current?.destination === destination ? { ...current, phase: 'accepted' } : current
        )
      );
    },
    [onSelectCanvas]
  );
  const defer = (id: string) => setPending((current) => current && { ...current, requested: id });
  return { pending, setPending, open, defer };
}

// The shell withholds its guarded command while saving. Only a switch started
// by this strip can collect a later click, never an unrelated draft save.
export function useCanvasTabSwitch(navigation: CanvasDocumentNavigation, active?: boolean) {
  const { onSelectCanvas } = navigation;
  const admitted = useContext(DocumentForeground);
  const foreground = active ?? admitted;
  const { pending, setPending, open, defer } = useTabSwitch(onSelectCanvas);
  useLayoutEffect(() => {
    if (!pending) return;
    if (!foreground) {
      setPending(null);
      return;
    }
    if (!onSelectCanvas) {
      if (pending.phase === 'issued') setPending({ ...pending, phase: 'saving' });
      return;
    }
    if (pending.phase === 'issued') return;
    const next = nextDocument(pending, navigation);
    setPending(null);
    if (next) open(next);
  }, [foreground, navigation, onSelectCanvas, open, pending, setPending]);

  return { open, pending, defer, onSelectCanvas };
}
