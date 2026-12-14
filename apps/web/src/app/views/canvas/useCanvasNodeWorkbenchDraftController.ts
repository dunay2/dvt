/** Owned concern: reconcile one authoritative selected node with one transient workbench draft. */
import {
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useReducer,
  type Dispatch,
  type SetStateAction,
} from 'react';

import {
  InspectorDestinations,
  recoverInspectorDestination,
  useRememberDestination,
} from './useInspectorDestination';
import type { CanonicalNode } from '../../types/canonical';
import {
  InspectorDrafts,
  useRetainInspectorDraft,
  type DraftControllerState,
} from './CanvasInspectorDrafts';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import {
  areCanvasInspectorNodeDraftsEqual,
  canonicalizeCanvasInspectorNodeDraft,
  createCanvasInspectorNodeDraft,
} from './canvasInspectorAuthoringModel';

export type CanvasNodeWorkbenchDraftController = Readonly<{
  draft: CanvasInspectorNodeDraft;
  tagsText: string;
  onDraftChange: Dispatch<SetStateAction<CanvasInspectorNodeDraft>>;
  onTagsTextChange: Dispatch<SetStateAction<string>>;
  onDraftSubmitted: (draft?: CanvasInspectorNodeDraft) => void;
  onResetDraft: () => void;
}>;

type DraftControllerAction =
  | Readonly<{
      type: 'authority-received';
      retained?: DraftControllerState;
      nodeId: string;
      draft: CanvasInspectorNodeDraft;
    }>
  | Readonly<{
      type: 'draft-changed';
      update: SetStateAction<CanvasInspectorNodeDraft>;
    }>
  | Readonly<{
      type: 'tags-text-changed';
      update: SetStateAction<string>;
    }>
  | Readonly<{
      type: 'draft-submitted';
      node: CanonicalNode;
      workspaceScope: WorkspaceScope | undefined;
      draft?: CanvasInspectorNodeDraft;
    }>
  | Readonly<{ type: 'reset-requested' }>;

function tagsTextFromDraft(draft: CanvasInspectorNodeDraft): string {
  return draft.tags.filter((tag) => !isSemanticCanvasNodeTag(tag)).join(', ');
}

function tagsFromText(value: string): readonly string[] {
  return value
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0 && !isSemanticCanvasNodeTag(tag));
}

function isSemanticCanvasNodeTag(tag: string): boolean {
  return tag === 'authoring' || tag.startsWith('template:') || tag.startsWith('target:');
}

function mergeBusinessTagsWithSemanticAuthority(
  authority: CanvasInspectorNodeDraft,
  businessTags: readonly string[]
): readonly string[] {
  return [
    ...authority.tags.filter(isSemanticCanvasNodeTag),
    ...businessTags.filter((tag) => !isSemanticCanvasNodeTag(tag)),
  ];
}

function createDraftControllerState(
  nodeId: string,
  authoritativeDraft: CanvasInspectorNodeDraft
): DraftControllerState {
  return {
    nodeId,
    authoritativeDraft,
    draft: authoritativeDraft,
    submittedDraft: null,
    tagsText: tagsTextFromDraft(authoritativeDraft),
  };
}

function resolveStateUpdate<T>(currentValue: T, update: SetStateAction<T>): T {
  return typeof update === 'function' ? (update as (previousValue: T) => T)(currentValue) : update;
}

function reconcileAuthority(
  previous: DraftControllerState,
  action: Extract<DraftControllerAction, { type: 'authority-received' }>
): DraftControllerState {
  const state = previous.nodeId === action.nodeId ? previous : action.retained;
  if (!state) return createDraftControllerState(action.nodeId, action.draft);
  if (
    state.submittedDraft != null &&
    areCanvasInspectorNodeDraftsEqual(state.submittedDraft, action.draft)
  ) {
    return createDraftControllerState(action.nodeId, action.draft);
  }

  if (!areCanvasInspectorNodeDraftsEqual(state.draft, state.authoritativeDraft)) {
    return {
      ...state,
      authoritativeDraft: action.draft,
    };
  }

  return createDraftControllerState(action.nodeId, action.draft);
}

function reduceDraftControllerState(
  state: DraftControllerState,
  action: DraftControllerAction
): DraftControllerState {
  switch (action.type) {
    case 'authority-received': {
      return reconcileAuthority(state, action);
    }
    case 'draft-changed':
      return {
        ...state,
        draft: resolveStateUpdate(state.draft, action.update),
        submittedDraft: null,
      };
    case 'tags-text-changed': {
      const tagsText = resolveStateUpdate(state.tagsText, action.update);
      return {
        ...state,
        draft: {
          ...state.draft,
          tags: mergeBusinessTagsWithSemanticAuthority(
            state.authoritativeDraft,
            tagsFromText(tagsText)
          ),
        },
        submittedDraft: null,
        tagsText,
      };
    }
    case 'draft-submitted':
      return {
        ...state,
        submittedDraft: canonicalizeCanvasInspectorNodeDraft(
          action.node,
          action.draft ?? state.draft,
          action.workspaceScope
        ),
      };
    case 'reset-requested':
      return createDraftControllerState(state.nodeId, state.authoritativeDraft);
  }
}

export function useCanvasNodeWorkbenchDraftController(
  node: CanonicalNode,
  workspaceScope?: WorkspaceScope
): CanvasNodeWorkbenchDraftController {
  const authoritativeDraft = useMemo(() => createCanvasInspectorNodeDraft(node), [node]);
  const drafts = useContext(InspectorDrafts);
  const identity = JSON.stringify([
    workspaceScope?.tenantId,
    workspaceScope?.projectId,
    workspaceScope?.environmentId,
    node.id,
  ]);
  const journal = useContext(InspectorDestinations);
  const initial = useMemo(
    () =>
      drafts?.get(identity) ??
      recoverInspectorDestination(
        createDraftControllerState(identity, authoritativeDraft),
        node.id,
        journal
      ),
    [drafts, identity, authoritativeDraft, node.id, journal]
  );
  const [state, dispatch] = useReducer(reduceDraftControllerState, initial);

  useLayoutEffect(() => {
    dispatch({
      type: 'authority-received',
      retained: initial,
      nodeId: identity,
      draft: authoritativeDraft,
    });
  }, [authoritativeDraft, identity, initial]);

  useRetainInspectorDraft(drafts, identity, state);
  useRememberDestination(identity, node.id, state);

  const onDraftChange = useCallback<Dispatch<SetStateAction<CanvasInspectorNodeDraft>>>(
    (update) => dispatch({ type: 'draft-changed', update }),
    []
  );
  const onTagsTextChange = useCallback<Dispatch<SetStateAction<string>>>(
    (update) => dispatch({ type: 'tags-text-changed', update }),
    []
  );
  const onDraftSubmitted = useCallback(
    (draft?: CanvasInspectorNodeDraft) =>
      dispatch({ type: 'draft-submitted', node, workspaceScope, draft }),
    [node, workspaceScope]
  );
  const onResetDraft = useCallback(() => {
    journal?.discard(node.id);
    dispatch({ type: 'reset-requested' });
  }, [journal, node.id]);

  return useMemo(
    () => ({
      draft: state.draft,
      tagsText: state.tagsText,
      onDraftChange,
      onTagsTextChange,
      onDraftSubmitted,
      onResetDraft,
    }),
    [onDraftChange, onDraftSubmitted, onResetDraft, onTagsTextChange, state.draft, state.tagsText]
  );
}
