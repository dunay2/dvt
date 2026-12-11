/** Own private edits and receipt adoption for the current Model draft. */
import { useCallback, useRef, useState } from 'react';
import { focusAfterCanvasNavigation } from '../useCanvasWorkbenchFocus';
import {
  readFirstModelDraft,
  retainFirstModelDraft,
  type FirstModelDraftContent,
} from './firstModelDraftStorage';

type Draft = FirstModelDraftContent & Readonly<{ address: string; admittedId?: string }>;

export function useRetainedFirstModelDraft(address: string | null, mayStart: boolean) {
  const [retained, setRetained] = useState<Draft | null>(null);
  const draft = retained?.address === address ? retained : null;
  const current = useRef(draft);
  current.current = draft;

  const openDraft = useCallback((): boolean => {
    if (address == null || !mayStart) return false;
    if (current.current == null) setRetained({ address, ...readFirstModelDraft(address) });
    focusAfterCanvasNavigation('[data-slot="canvas-first-model-name"]');
    return true;
  }, [address, mayStart]);

  function edit(update: (draft: Draft) => FirstModelDraftContent) {
    const active = current.current;
    if (active?.address !== address) return;
    const next = { ...active, ...update(active) };
    current.current = next;
    retainFirstModelDraft(active.address, next);
    setRetained(next);
  }

  return {
    draft,
    setRetained,
    openDraft,
    rename: (name: string) => edit((active) => ({ ...active, name })),
    retainImportedSources: (ids: readonly string[]) =>
      edit((active) => ({ ...active, sourceIds: [...new Set([...active.sourceIds, ...ids])] })),
  };
}
