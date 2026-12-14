import { queryKeys } from '../../queries/queryKeys';
import type { CanvasDraftRepository } from './canvasDraftRepository';
import {
  type CanvasAuthoringDraftRecord,
  type CanvasAuthoringDraftReadModel,
} from './canvasDraftReadModel';

type CanvasDraftQueryClient = {
  cancelQueries: (args: { queryKey: readonly unknown[] }) => Promise<unknown>;
  fetchQuery: <T>(args: {
    staleTime: number;
    queryKey: readonly unknown[];
    queryFn: () => Promise<T>;
  }) => Promise<T>;
  invalidateQueries: (args: { queryKey: readonly unknown[] }) => Promise<unknown>;
  setQueryData: (queryKey: readonly unknown[], value: unknown) => void;
};

export type CanvasDraftQueryCache = {
  fetchLatestRemoteDraftState: () => Promise<CanvasAuthoringDraftReadModel>;
  fetchLatestRemoteDraft: () => Promise<CanvasAuthoringDraftRecord | null>;
  refreshWorkspaceFilesAfterSourceRemoval: () => Promise<void>;
  replaceRemoteDraftState: (state: CanvasAuthoringDraftReadModel) => void;
};

export function createCanvasDraftQueryCache(
  queryClient: CanvasDraftQueryClient,
  workspaceLayoutKey: string,
  draftRepository: CanvasDraftRepository
): CanvasDraftQueryCache {
  const graphDraftKey = queryKeys.workspace.forLayout(workspaceLayoutKey).graphDraft();

  async function fetchLatestRemoteDraftState() {
    await queryClient.cancelQueries({ queryKey: graphDraftKey });
    return queryClient.fetchQuery({
      staleTime: 0,
      queryKey: graphDraftKey,
      queryFn: () => draftRepository.readGraphDraftState(),
    });
  }

  return {
    fetchLatestRemoteDraftState,
    fetchLatestRemoteDraft: async () => (await fetchLatestRemoteDraftState()).record,
    refreshWorkspaceFilesAfterSourceRemoval: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.workspace.forLayout(workspaceLayoutKey).fileTree(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.workspace.forLayout(workspaceLayoutKey).fileContentRoot(),
        }),
      ]);
    },
    replaceRemoteDraftState: (state) => {
      queryClient.setQueryData(graphDraftKey, state);
    },
  };
}
