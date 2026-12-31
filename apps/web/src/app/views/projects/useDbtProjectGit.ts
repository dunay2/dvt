/** Coordinate an explicit review of saved sources with an optimistic project commit. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DbtProjectGitConflict } from '../../ports/dbtProjectGit';
import { principalQueryKey, queryKeys } from '../../queries/queryKeys';
import { useWorkspaceQueryContext } from '../../queries/workspaceQueries';
import {
  useWorkspaceFileHistoryQueryPort,
  useWorkspaceFileVersionCommandPort,
} from '../../services/AppServicesContext';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import type { ProjectGitTarget } from './dbtProjectGitModel';

export function useDbtProjectGit({ configuration, projectRoot }: ProjectGitTarget) {
  const { scope, layoutKey } = useWorkspaceQueryContext();
  const principal = useAuthorizationStore((s) => s.principalId);
  const permissions = useAuthorizationStore((s) => s.userPermissions);
  const history = useWorkspaceFileHistoryQueryPort();
  const versions = useWorkspaceFileVersionCommandPort();
  const cache = useQueryClient();
  const keys = queryKeys.workspace.forLayout(layoutKey);
  const review = useQuery({
    queryKey: principalQueryKey(keys.dbtGitStatus(configuration), principal),
    queryFn: () => history.getDbtProjectGitStatus({ path: configuration, scope }),
    enabled: false,
    gcTime: 0,
    retry: false,
  });
  const status = review.isFetchedAfterMount && review.isSuccess ? review.data : undefined;
  const writable = permissions.canSaveFiles === true;
  const command = useMutation({
    mutationFn: async (message: string) => {
      if (!writable || review.isFetching) throw new DbtProjectGitConflict();
      if (!status?.changes.length) throw new DbtProjectGitConflict();
      return versions.commitFileVersion({
        path: configuration,
        scope,
        expectedContentSha256: status.contentSha256,
        dbtProject: { expectedHead: status.head },
        ...(message ? { message } : {}),
      });
    },
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: keys.dbtHistoryRoot(projectRoot) }),
        review.refetch(),
      ]);
    },
  });
  function refresh(): void {
    if (command.isPending || review.isFetching) return;
    command.reset();
    void review.refetch();
  }
  return {
    status,
    writable,
    refresh,
    command,
    loading: review.isFetching,
    unavailable: review.isError,
    conflict: command.error instanceof DbtProjectGitConflict,
  };
}
