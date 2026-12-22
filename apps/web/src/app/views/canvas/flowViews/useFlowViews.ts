/** Coordinate saved views with the guarded Flow selection and the workspace file ports. */
import { useLayoutEffect, useRef, useState, type ContextType } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useReactFlow } from '@xyflow/react';
import {
  useWorkspaceQueryContext,
  useWorkspaceFileTreeQuery,
} from '../../../queries/workspaceQueries';
import { queryKeys } from '../../../queries/queryKeys';
import {
  useWorkspaceFilesQueryPort,
  useFlowViewRemovalCommandPort,
  useWorkspaceFileContentCommandPort,
  useWorkspaceFileVersionCommandPort,
} from '../../../services/AppServicesContext';
import { useScopedFileOperation } from '../../code/useScopedFileOperation';
import type { FlowRecall, Target, FlowViewDensityContext } from './FlowViewProject';
import { captureView, applyView } from './flowViewLayout';
import { assertViewScope, readFlowView } from '@dvt/contracts';
import { encodeFlowView } from './flowView';
import { readProjectView, publishFlowView, type ViewPublication } from './flowViewFiles';

export type ViewSession = Readonly<{
  target: Target;
  principal: string;
  density: NonNullable<ContextType<typeof FlowViewDensityContext>>;
}>;
type Selection = Pick<FlowRecall, 'path' | 'digest' | 'revision'>;
type Dialog =
  | { kind: 'save' }
  | { kind: 'history'; path: string }
  | { kind: 'remove'; path: string; digest: string };
type Feedback =
  'saved' | 'committed' | 'partial' | 'missing' | 'loaded' | 'version' | 'removed' | 'changed';

function useViewFiles() {
  const reader = useWorkspaceFilesQueryPort();
  const writer = useWorkspaceFileContentCommandPort();
  const removal = useFlowViewRemovalCommandPort();
  const git = useWorkspaceFileVersionCommandPort();
  const { scope, layoutKey } = useWorkspaceQueryContext();
  const cache = useQueryClient();
  const keys = queryKeys.workspace.forLayout(layoutKey);
  const tree = useWorkspaceFileTreeQuery();
  function refresh(path: string): void {
    for (const queryKey of [
      keys.fileTree(),
      keys.fileContent(path),
      keys.fileHistory(path, ['pages']),
    ])
      void cache.invalidateQueries({ queryKey });
  }
  return { reader, writer, removal, git, scope, refresh, tree };
}

export function useFlowViews({ target, density, principal }: ViewSession) {
  const files = useViewFiles();
  const { scope } = files;
  const { owner, recall } = target;
  const { getViewport } = useReactFlow();
  const { perform, current, busy, message, setMessage } = useScopedFileOperation<Feedback>(scope);
  const [selected, setSelected] = useState<Selection>();
  const [dialog, setDialog] = useState<Dialog>();
  const { activeCanvasId, canvasDocuments } = owner.panels;
  useRecall({ target, density, principal }, (selection) => {
    setSelected(selection);
    setMessage(recallMessage(selection));
  });

  function show(next: FlowRecall): void {
    const id = next.view.canvasId;
    setDialog(undefined);
    if (activeCanvasId === id) {
      recall(next);
      return;
    }
    if (!owner.onSelectCanvas || !canvasDocuments.some((doc) => doc.id === id)) {
      setMessage('missing');
      return;
    }
    owner.onSelectCanvas(id, () => recall(next));
  }
  function open(
    path: string,
    version?: Readonly<{ content: string; commitSha: string }>
  ): Promise<void> {
    return perform(async () => {
      const next = version
        ? { path, revision: version.commitSha, view: readFlowView(version.content, scope) }
        : await readProjectView(files.reader, path, scope);
      if (current()) show({ ...next, principal });
    });
  }
  function save(input: Pick<ViewPublication, 'path' | 'git' | 'message'>): Promise<void> {
    return perform(async () => {
      const view = captureView(owner, density, getViewport());
      const content = encodeFlowView(scope, view, owner.graph.nodesWithImpact);
      const previous = input.path === selected?.path ? selected.digest : undefined;
      const result = await publishFlowView(
        {
          saveFileContent: (request) => files.writer.saveFileContent(request),
          commitFileVersion: (request) => files.git.commitFileVersion(request),
        },
        { ...input, content, previous, scope }
      );
      if (!current()) return;
      files.refresh(input.path);
      setSelected({
        path: input.path,
        digest: result.digest,
        revision: result.commit ?? undefined,
      });
      setMessage(input.git ? commitStatus(result.commit) : 'saved');
      setDialog(undefined);
    });
  }
  function prepareRemoval(path: string): Promise<void> {
    return perform(async () => {
      const { digest } = await readProjectView(files.reader, path, scope);
      if (!current()) return;
      const opened = selected?.path === path ? selected.digest : undefined;
      if (opened && opened !== digest) {
        setMessage('changed');
        return;
      }
      setDialog({ kind: 'remove', path, digest });
    });
  }
  async function remove(): Promise<void> {
    if (dialog?.kind !== 'remove') return;
    const { path, digest } = dialog;
    await perform(async () => {
      await files.removal.deleteFlowView({ scope, path, digest });
      if (!current()) return;
      files.refresh(path);
      setSelected((value) => (value?.path === path ? undefined : value));
      setDialog(undefined);
      setMessage('removed');
    });
  }
  function display(next?: Exclude<Dialog, { kind: 'remove' }>): void {
    if (busy) return;
    setMessage(undefined);
    setDialog(next);
  }
  return {
    tree: files.tree,
    selected,
    dialog,
    display,
    busy,
    message,
    open,
    save,
    prepareRemoval,
    remove,
  };
}
function commitStatus(commit?: string | null): Feedback {
  return commit ? 'committed' : 'partial';
}
export type FlowViews = ReturnType<typeof useFlowViews>;

function recallMessage(selection?: Selection): Feedback | 'unavailable' {
  if (!selection) return 'unavailable';
  return selection.revision ? 'version' : 'loaded';
}
function useRecall(
  { target, density, principal }: ViewSession,
  onApplied: (selection?: Selection) => void
): void {
  const { owner, recall, pending } = target;
  const { scope } = useWorkspaceQueryContext();
  const { setViewport } = useReactFlow();
  const applied = useRef<FlowRecall | undefined>(undefined);
  const { activeCanvasId } = owner.panels;

  useLayoutEffect(() => {
    if (!pending || pending === applied.current) return;
    if (activeCanvasId !== pending.view.canvasId) return;
    applied.current = pending;
    recall();
    if (pending.principal !== principal) return;
    try {
      assertViewScope(pending.view, scope);
      applyView(owner, density, pending.view, setViewport);
      onApplied({ path: pending.path, digest: pending.digest, revision: pending.revision });
    } catch {
      onApplied();
    }
  }, [pending, activeCanvasId, principal, scope, owner, density, setViewport, recall, onApplied]);
}
