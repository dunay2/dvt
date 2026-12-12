/** Limit the command to the active graph draft and its acknowledged imported sources. */
import {
  workspaceNodeDefinitionId,
  ConnectedSourceRefSchema,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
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

function bindingTarget(node: WorkspaceGraphAuthoringNode) {
  if (node.pluginId !== 'dvt.warehouse-source' || node.kind !== 'dvt:source') return;
  const ref = ConnectedSourceRefSchema.safeParse(node.metadata?.connectedSourceRef);
  if (!ref.success || !node.path) return;
  const { connectionRef, sourceObjectId } = ref.data;
  return {
    nodeId: node.id,
    name: node.name,
    connectionId: connectionRef.connectionId,
    sourceObjectId,
  };
}
export type BindingTarget = NonNullable<ReturnType<typeof bindingTarget>>;

function activeSources({ persistedDraft, activeCanvasId }: State) {
  const draft = persistedDraft?.draft;
  const current = draft?.canvases?.find((entry) => entry.canvas.id === activeCanvasId);
  if (current) return current.nodes;
  return draft?.canvas.id === activeCanvasId ? draft?.nodes : undefined;
}

function sourceIndex(nodes: readonly WorkspaceGraphAuthoringNode[] | undefined) {
  const targets = new Map<string, BindingTarget>();
  nodes?.forEach((node) => {
    const target = bindingTarget(node);
    if (target) targets.set(node.id, target);
  });
  for (const node of nodes ?? []) {
    const definition = workspaceNodeDefinitionId(node);
    if (!definition) continue;
    const source = targets.get(definition);
    if (source) targets.set(node.id, source);
  }
  return targets;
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
  const nodes = rebind && permitsChange(state) ? activeSources(state) : undefined;
  const sources = useMemo(() => sourceIndex(nodes), [nodes]);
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
