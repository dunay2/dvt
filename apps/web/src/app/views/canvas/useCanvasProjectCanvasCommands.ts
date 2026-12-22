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
import { executeSelectCanvasDocumentCommand } from './canvasProjectCanvasLifecycleCommand';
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

export function useCanvasProjectCanvasCommands({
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
}: CanvasProjectCanvasLifecycleCommandDto): Pick<
  CanvasDraftLifecycle,
  'handleCreateCanvasDocument' | 'handleSelectCanvasDocument'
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
  return { handleCreateCanvasDocument, handleSelectCanvasDocument };
}
