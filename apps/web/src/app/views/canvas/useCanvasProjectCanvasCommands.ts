/** Owned concern: adapt project Canvas create/select actions to the current guarded draft command DTO. */
import { useCallback, useMemo } from 'react';
import { useSessionContext, useShellFeedback } from '../../services/AppServicesContext';
import type { SessionContextPort, WorkspaceScope } from '../../ports/sessionContext';
import type { ShellCanvasOperation } from '../../ports/shellFeedback';
import { sameWorkspaceScopeIdentity } from '../../services/session/workspaceScopeSelectionPort';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import type {
  CanvasDraftLifecycle,
  CanvasProjectCanvasLifecycleCommandDto,
} from './canvasDraftLifecycle.types';
import { executeCreateCanvasDocumentCommand } from './canvasCreateCanvasDocumentCommand';
import { useProjectDeletionCopy } from './explorer/projectDeletionCopy';
import { describeFlowRemoval, type FlowRemoval } from './canvasProjectFlowRemoval';
import {
  executeDeleteCanvasDocumentCommand,
  executeSelectCanvasDocumentCommand,
} from './canvasProjectCanvasLifecycleCommand';
import { listProjectCanvasDocuments } from './canvasProjectCanvasLifecycle';
import { canvasViewCopy } from './copy';

function currentWorkspace(context: SessionContextPort): WorkspaceScope | null {
  try {
    return context.getWorkspaceScopeSnapshot();
  } catch {
    return null;
  }
}

function useReportCanvasOperation(): (
  operation: ShellCanvasOperation,
  copy: Readonly<{ success: string; error: string }>,
  execute: () => Promise<boolean>
) => Promise<boolean> {
  const feedback = useShellFeedback();
  const sessionContext = useSessionContext();
  return useCallback(
    async (operation, copy, execute) => {
      const workspace = currentWorkspace(sessionContext);
      if (workspace == null) return false;
      const { principalId } = useAuthorizationStore.getState();
      const saved = await execute();
      const activeWorkspace = currentWorkspace(sessionContext);
      if (activeWorkspace == null || !sameWorkspaceScopeIdentity(workspace, activeWorkspace))
        return false;
      if (principalId !== useAuthorizationStore.getState().principalId) return false;
      if (saved) feedback.success(copy.success, operation);
      else feedback.error(copy.error, operation);
      return saved;
    },
    [feedback, sessionContext]
  );
}

function useSelectCanvasDocument(
  commandDto: CanvasProjectCanvasLifecycleCommandDto,
  report: ReturnType<typeof useReportCanvasOperation>
): CanvasDraftLifecycle['handleSelectCanvasDocument'] {
  return useCallback(
    async (canvasId, onSelected, guard) => {
      if (guard && !guard.stillCurrent()) return;
      const title =
        listProjectCanvasDocuments(commandDto.currentDraftPayload).find(
          (canvas) => canvas.id === canvasId
        )?.title ?? canvasId;
      const saved = await report(
        { action: 'open', title },
        {
          success: canvasViewCopy.canvasSelectionSaved,
          error: canvasViewCopy.canvasSelectionFailed,
        },
        () =>
          executeSelectCanvasDocumentCommand({
            ...commandDto,
            canvasId,
            requiredModelId: guard?.requiredModelId,
          })
      );
      if (guard && !guard.stillCurrent()) return;
      if (saved) onSelected?.();
      else guard?.onRejected();
    },
    [commandDto, report]
  );
}

function useCreateCanvasDocument(
  commandDto: CanvasProjectCanvasLifecycleCommandDto,
  report: ReturnType<typeof useReportCanvasOperation>
): CanvasDraftLifecycle['handleCreateCanvasDocument'] {
  return useCallback(
    async (command) => {
      await report(
        { action: 'create', title: command.title },
        { success: canvasViewCopy.canvasCreated, error: canvasViewCopy.canvasCreationFailed },
        () => executeCreateCanvasDocumentCommand({ ...commandDto, command })
      );
    },
    [commandDto, report]
  );
}

function matchesDeletionOwner(
  workspace: WorkspaceScope,
  session: SessionContextPort,
  principal: string | null
): boolean {
  const current = currentWorkspace(session);
  if (!current || !principal) return false;
  return (
    sameWorkspaceScopeIdentity(workspace, current) &&
    principal === useAuthorizationStore.getState().principalId
  );
}

function useRemoveFlow(
  commandDto: CanvasProjectCanvasLifecycleCommandDto,
  workspaceScope: WorkspaceScope,
  report: ReturnType<typeof useReportCanvasOperation>
): FlowRemoval | undefined {
  const principal = useAuthorizationStore((state) => state.principalId);
  const session = useSessionContext();
  const copy = useProjectDeletionCopy().flow;
  const data = commandDto.graphDraftQuery.data;
  const record = data?.accessMode === 'writable' ? data.record : null;
  const details = useMemo(() => (record ? describeFlowRemoval(record) : null), [record]);
  return useMemo(() => {
    if (!details || !principal) return undefined;
    const stillCurrent = () => matchesDeletionOwner(workspaceScope, session, principal);
    return {
      ownerId: principal,
      details,
      execute: async (confirmation) => {
        if (!stillCurrent()) return false;
        return report({ action: 'delete', title: details.title }, copy, () =>
          executeDeleteCanvasDocumentCommand({ ...commandDto, confirmation, stillCurrent })
        );
      },
    };
  }, [commandDto, details, workspaceScope, principal, session, copy, report]);
}

export function useCanvasProjectCanvasCommands({
  workspaceScope,
  restoreLayout,
  currentDraftPayload,
  draftRepository,
  graphDraftQuery,
  draftQueryCache,
  canPersistGraphDraft,
  setDraftSession,
  setDraftSaveStatus,
  lastSavedSignatureRef,
  invalidateInFlightSaveAttempt,
}: CanvasProjectCanvasLifecycleCommandDto & { workspaceScope: WorkspaceScope }): Pick<
  CanvasDraftLifecycle,
  'handleCreateCanvasDocument' | 'handleSelectCanvasDocument' | 'flowRemoval'
> {
  const commandDto = useMemo(
    () => ({
      restoreLayout,
      currentDraftPayload,
      draftRepository,
      graphDraftQuery: {
        data: graphDraftQuery.data,
        isPending: graphDraftQuery.isPending,
        isError: graphDraftQuery.isError,
      },
      draftQueryCache,
      canPersistGraphDraft,
      setDraftSession,
      setDraftSaveStatus,
      lastSavedSignatureRef,
      invalidateInFlightSaveAttempt,
    }),
    [
      restoreLayout,
      currentDraftPayload,
      draftRepository,
      graphDraftQuery.data,
      graphDraftQuery.isPending,
      graphDraftQuery.isError,
      draftQueryCache,
      canPersistGraphDraft,
      setDraftSession,
      setDraftSaveStatus,
      lastSavedSignatureRef,
      invalidateInFlightSaveAttempt,
    ]
  );
  const report = useReportCanvasOperation();
  const handleCreateCanvasDocument = useCreateCanvasDocument(commandDto, report);
  const handleSelectCanvasDocument = useSelectCanvasDocument(commandDto, report);
  const flowRemoval = useRemoveFlow(commandDto, workspaceScope, report);
  return { handleCreateCanvasDocument, handleSelectCanvasDocument, flowRemoval };
}
