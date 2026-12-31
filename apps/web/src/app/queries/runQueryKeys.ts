/** Run read models share a prefix for invalidation. */
import type { RunEvent } from '../types/engine';
import type { WorkspaceScope } from '../ports/sessionContext';
export const runQueryKeys = {
  root: () => ['runs'] as const,
  summaries: (workspaceLayoutKey: string) => ['runs', 'summaries', workspaceLayoutKey] as const,
  snapshot: (workspaceLayoutKey: string, runId: string | undefined) =>
    ['runs', 'snapshot', workspaceLayoutKey, runId] as const,
  dbtStepEvidence: (
    scope: WorkspaceScope,
    event: Pick<RunEvent, 'runId' | 'runSeq'>,
    digest: string
  ) =>
    [
      'runs',
      'dbt-step-evidence',
      scope.tenantId,
      scope.projectId,
      scope.environmentId,
      event.runId,
      event.runSeq,
      digest,
    ] as const,
  eventFeed: (workspaceLayoutKey: string, runId: string | undefined) =>
    ['runs', 'event-feed', workspaceLayoutKey, runId] as const,
} as const;
