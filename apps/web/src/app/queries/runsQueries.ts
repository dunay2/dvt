import { useQuery } from '@tanstack/react-query';
import type { RunSnapshot, RunSummaryItem, UiRunStatus } from '../ports/runs';
import { useRunsService } from '../services/AppServicesContext';
import { useAuthorizationStore } from '../stores/authorizationStore';
import { principalQueryKey, queryKeys } from './queryKeys';

export const RUN_DETAIL_STATUS_REFRESH_INTERVAL_MS = 1_000;
export const RUNS_LIST_STATUS_REFRESH_INTERVAL_MS = 5_000;

type QueryStateReader<TData> = {
  state: {
    data: TData | undefined;
  };
};

export function isActiveRunStatus(status: UiRunStatus | undefined): boolean {
  return status === 'pending' || status === 'running';
}

export function getRunStatusRefreshInterval(status: UiRunStatus | undefined): number | false {
  return isActiveRunStatus(status) ? RUN_DETAIL_STATUS_REFRESH_INTERVAL_MS : false;
}

function getRunSummariesRefreshInterval(query: QueryStateReader<RunSummaryItem[]>): number | false {
  return query.state.data?.some((run) => isActiveRunStatus(run.status))
    ? RUNS_LIST_STATUS_REFRESH_INTERVAL_MS
    : false;
}

function getRunSnapshotRefreshInterval(
  query: QueryStateReader<RunSnapshot | null>
): number | false {
  return getRunStatusRefreshInterval(query.state.data?.status);
}

function useRunSummariesOptions(workspaceLayoutKey: string) {
  const runsService = useRunsService();
  const principalId = useAuthorizationStore((state) => state.principalId);
  return {
    queryKey: principalQueryKey(queryKeys.runs.summaries(workspaceLayoutKey), principalId),
    queryFn: () => runsService.listRunSummaries(),
  };
}

export function useScopedRunSummariesQuery(workspaceLayoutKey: string) {
  return useQuery({
    ...useRunSummariesOptions(workspaceLayoutKey),
    refetchInterval: getRunSummariesRefreshInterval,
  });
}

export function useScopedRunSummariesQueryForHistory(workspaceLayoutKey: string, enabled: boolean) {
  return useQuery({
    ...useRunSummariesOptions(workspaceLayoutKey),
    enabled,
    staleTime: 30_000,
  });
}

export function useRunSnapshotQuery(workspaceLayoutKey: string, runId: string | undefined) {
  const runsService = useRunsService();
  const principalId = useAuthorizationStore((state) => state.principalId);
  return useQuery({
    queryKey: principalQueryKey(queryKeys.runs.snapshot(workspaceLayoutKey, runId), principalId),
    queryFn: () => runsService.getRunSnapshot(runId!),
    enabled: Boolean(runId),
    refetchInterval: getRunSnapshotRefreshInterval,
    staleTime: 5_000,
  });
}
