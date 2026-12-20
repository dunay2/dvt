/** Owned concern: fetch one immutable diagnostic only while its dialog is mounted. */
import { type DbtStepEvidence } from '@dvt/contracts';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { useRunsService, useSessionContext } from '../services/AppServicesContext';
import { inEventScope } from '../services/runs/readDbtStepEvidence';
import type { RunEvent } from '../types/engine';
import { useAuthorizationStore } from '../stores/authorizationStore';
import { principalQueryKey, queryKeys } from './queryKeys';

export function useDbtStepEvidence(
  event: RunEvent,
  digest: string
): UseQueryResult<DbtStepEvidence> | null {
  const service = useRunsService();
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  const principalId = useAuthorizationStore((state) => state.principalId);
  const enabled = inEventScope(event, scope);
  const result = useQuery({
    queryKey: principalQueryKey(queryKeys.runs.dbtStepEvidence(scope, event, digest), principalId),
    queryFn: () => service.readDbtStepEvidence(event),
    enabled,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  return enabled ? result : null;
}
