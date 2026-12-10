/** Owned concern: adapt project Canvas create/select actions to the current guarded draft command DTO. */
import { useCallback, useMemo } from 'react';
import { useSessionContext, useShellFeedback } from '../../services/AppServicesContext';
import type { SessionContextPort, WorkspaceScope } from '../../ports/sessionContext';
import { sameWorkspaceScopeIdentity } from '../../services/session/workspaceScopeSelectionPort';
import type {
  CanvasDraftLifecycle,
  CanvasProjectCanvasLifecycleCommandDto,
} from './canvasDraftLifecycle.types';
import { executeCreateCanvasDocumentCommand } from './canvasCreateCanvasDocumentCommand';
import { executeSelectCanvasDocumentCommand } from './canvasProjectCanvasLifecycleCommand';
import { canvasViewCopy } from './copy';

function currentWorkspace(context: SessionContextPort): WorkspaceScope | null {
  try {
    return context.getWorkspaceScopeSnapshot();
  } catch {
    return null;
  }
}

function useSelectCanvasDocument(
  commandDto: CanvasProjectCanvasLifecycleCommandDto
): CanvasDraftLifecycle['handleSelectCanvasDocument'] {
  const feedback = useShellFeedback();
  const sessionContext = useSessionContext();
  return useCallback(
    async (canvasId, onSelected) => {
      const workspace = currentWorkspace(sessionContext);
      if (workspace == null) return;
      const selected = await executeSelectCanvasDocumentCommand({ ...commandDto, canvasId });
      const activeWorkspace = currentWorkspace(sessionContext);
      if (activeWorkspace == null || !sameWorkspaceScopeIdentity(workspace, activeWorkspace))
        return;
      if (!selected) {
        feedback.error(canvasViewCopy.canvasSelectionFailed);
        return;
      }
      feedback.success(canvasViewCopy.canvasSelectionSaved);
      onSelected?.();
    },
    [commandDto, feedback, sessionContext]
  );
}

export function useCanvasProjectCanvasCommands({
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
  const handleCreateCanvasDocument = useCallback<
    CanvasDraftLifecycle['handleCreateCanvasDocument']
  >(
    async (command) => {
      await executeCreateCanvasDocumentCommand({ ...commandDto, command });
    },
    [commandDto]
  );
  const handleSelectCanvasDocument = useSelectCanvasDocument(commandDto);
  return { handleCreateCanvasDocument, handleSelectCanvasDocument };
}
