/** Reveal an imported definition once it exists in the retained project catalogue. */
import { useEffect, type RefObject } from 'react';
import type { CanonicalNode } from '../../../types/canonical';

export function useImportedSourceFocus(
  rootRef: RefObject<HTMLDivElement>,
  catalogue: readonly CanonicalNode[] | undefined,
  importedSourceIds: readonly string[],
  onImportFocusComplete?: () => void
): void {
  useEffect(
    function revealImportedSource() {
      if (importedSourceIds.length === 0) return;
      const registered = catalogue?.some((node) => importedSourceIds.includes(node.id));
      if (!registered) return;
      revealCanvasImportedSource(rootRef.current, importedSourceIds[0], onImportFocusComplete);
    },
    [catalogue, importedSourceIds, onImportFocusComplete, rootRef]
  );
}

function revealCanvasImportedSource(
  root: HTMLDivElement | null,
  firstImportedId: string | undefined,
  onComplete: (() => void) | undefined
): void {
  const first = Array.from(root?.querySelectorAll<HTMLElement>('[data-element-id]') ?? []).find(
    (element) => element.dataset.elementId === firstImportedId
  );
  first?.scrollIntoView?.({ block: 'nearest' });
  onComplete?.();
}
