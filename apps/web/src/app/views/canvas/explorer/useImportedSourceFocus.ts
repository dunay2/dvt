/** Reveal one imported catalogue row in its owning panel, without inspecting or placing it. */
import { useEffect, useRef, type RefObject } from 'react';
import { useExplorerCatalogue } from './ExplorerResources';
import type { CanvasExplorerCatalogPresentation } from './CanvasExplorer.types';

type Request = Readonly<{
  root: RefObject<HTMLDivElement>;
  id: string;
  presentation: CanvasExplorerCatalogPresentation;
  complete?: () => void;
}>;

function clearBlockingFilter(presentation: CanvasExplorerCatalogPresentation, inline: boolean) {
  if (inline && presentation.query) presentation.onQuery('');
  if (!inline && presentation.sourceQuery) presentation.onSourceQuery('');
}

function importedRow(root: Request['root'], id: string): HTMLElement | undefined {
  const elements = root.current?.querySelectorAll<HTMLElement>('[data-element-id]');
  return Array.from(elements ?? []).find((element) => element.dataset.elementId === id);
}

export function ImportedSourceFocus({ root, id, presentation, complete }: Request): null {
  const { connections, showConnections } = useExplorerCatalogue();
  const revealed = useRef<string>();
  useEffect(() => {
    if (revealed.current === id) return;
    if (connections === 'hidden') {
      showConnections?.();
      return;
    }
    if (!presentation.sourcesOpen) {
      presentation.onSourcesOpenChange(true);
      return;
    }
    const row = importedRow(root, id);
    if (!row) {
      clearBlockingFilter(presentation, connections === 'inline');
      return;
    }
    revealed.current = id;
    row.scrollIntoView?.({ block: 'nearest' });
    complete?.();
  }, [connections, showConnections, root, id, presentation, complete]);
  return null;
}
