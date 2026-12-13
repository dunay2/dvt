/** Limit the command to the active graph draft and its acknowledged imported sources. */
import { sourceIndex } from './sourceBindingIndex';
import { useMemo, useState, type ReactNode } from 'react';
import { SourceBindingContext } from '../../../components/canvas/sourceBindingContext';
import { useOptionalWarehouseSourceImportPort } from '../../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import type { useCanvasController } from '../useCanvasController';
import { bindingCopy } from './sourceBindingCopy';
import { SourceBindingDialog } from './SourceBindingDialog';

type State = Pick<
  ReturnType<typeof useCanvasController>,
  | 'activeCanvasId'
  | 'workspaceLayoutKey'
  | 'authorizationPermissions'
  | 'userPermissions'
  | 'persistedDraft'
  | 'draftSaveStatus'
  | 'adoptSourceRevision'
>;

function activeSources({ persistedDraft, activeCanvasId }: State) {
  const draft = persistedDraft?.draft;
  const current = draft?.canvases?.find((entry) => entry.canvas.id === activeCanvasId);
  if (current) return current;
  return draft?.canvas.id === activeCanvasId ? draft : undefined;
}

function permitsChange(state: State) {
  if (
    !state.authorizationPermissions?.canRebindWarehouseSource ||
    !state.userPermissions.canEditEdges
  )
    return false;
  return state.draftSaveStatus === 'saved' || state.draftSaveStatus === 'idle';
}

function useBindingAccess(state: State) {
  const rebind = useOptionalWarehouseSourceImportPort()?.rebindSource;
  const graph = rebind && permitsChange(state) ? activeSources(state) : undefined;
  const sources = useMemo(() => sourceIndex(graph), [graph]);
  const revision = state.persistedDraft?.revision;
  return {
    rebind,
    sources,
    revision,
    owner: JSON.stringify([state.workspaceLayoutKey, state.activeCanvasId, revision]),
  };
}

export function SourceBindingProvider({
  state,
  children,
}: Readonly<{ state: State; children: ReactNode }>) {
  const { sources, owner, revision, rebind } = useBindingAccess(state);
  const language = useApplicationLanguageStore((store) => store.language);
  const copy = bindingCopy[language];
  const [choice, choose] = useState<{ owner: string; id: string } | null>(null);
  const action = useMemo(
    () => (id: string) =>
      sources.has(id) ? { label: copy.title, open: () => choose({ id, owner }) } : undefined,
    [copy, owner, sources]
  );
  const selected = choice?.owner === owner ? sources.get(choice.id) : undefined;
  if (choice && !selected) choose(null);
  return (
    <SourceBindingContext.Provider value={action}>
      {children}
      {selected && revision && rebind ? (
        <SourceBindingDialog
          key={owner}
          copy={copy}
          target={selected}
          revision={revision}
          rebind={rebind}
          accept={state.adoptSourceRevision}
          close={() => choose(null)}
        />
      ) : null}
    </SourceBindingContext.Provider>
  );
}
