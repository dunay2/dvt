/** Keep only pending inspector edits for the lifetime of this workspace. */
import { createContext, useMemo, useLayoutEffect, type ReactNode } from 'react';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import { areCanvasInspectorNodeDraftsEqual } from './canvasInspectorAuthoringModel';
export type DraftControllerState = Readonly<{
  nodeId: string;
  authoritativeDraft: CanvasInspectorNodeDraft;
  draft: CanvasInspectorNodeDraft;
  submittedDraft: CanvasInspectorNodeDraft | null;
  tagsText: string;
}>;

export function useRetainInspectorDraft(
  drafts: Map<string, DraftControllerState> | null,
  identity: string,
  state: DraftControllerState
) {
  useLayoutEffect(() => {
    if (!drafts || state.nodeId !== identity) return;
    if (areCanvasInspectorNodeDraftsEqual(state.draft, state.authoritativeDraft))
      drafts.delete(identity);
    else drafts.set(identity, state);
  }, [drafts, identity, state]);
}

export const InspectorDrafts = createContext<Map<string, DraftControllerState> | null>(null);

export function CanvasInspectorDrafts({
  scopeKey,
  children,
}: Readonly<{
  scopeKey: string | null | undefined;
  children: ReactNode;
}>) {
  const values = useMemo(() => new Map<string, DraftControllerState>(), [scopeKey]);
  return <InspectorDrafts.Provider value={values}>{children}</InspectorDrafts.Provider>;
}
