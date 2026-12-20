/** Owned concern: fetch one immutable diagnostic only while its dialog is mounted. */
import type { DbtStepEvidence, DbtTestFailureSample } from '@dvt/contracts';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { useRunsService, useSessionContext } from '../services/AppServicesContext';
import { inEventScope } from '../services/runs/readDbtStepEvidence';
import type { RunEvent } from '../types/engine';
import { useAuthorizationStore } from '../stores/authorizationStore';
import { principalQueryKey, queryKeys } from './queryKeys';

function useDbtEventRead<T>(
  event: RunEvent,
  digest: string,
  read: () => Promise<T>,
  suffix: readonly string[]
): UseQueryResult<T> | null {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  const principalId = useAuthorizationStore((state) => state.principalId);
  const enabled = inEventScope(event, scope);
  const result = useQuery({
    queryKey: principalQueryKey(
      [...queryKeys.runs.dbtStepEvidence(scope, event, digest), ...suffix],
      principalId
    ),
    queryFn: read,
    enabled,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  return enabled ? result : null;
}
export function useDbtStepEvidence(
  event: RunEvent,
  digest: string
): UseQueryResult<DbtStepEvidence> | null {
  const service = useRunsService();
  return useDbtEventRead(event, digest, () => service.readDbtStepEvidence(event), []);
}
export function useDbtFailureSample(
  event: RunEvent,
  digest: string,
  invocationId: string
): UseQueryResult<DbtTestFailureSample> | null {
  const service = useRunsService();
  return useDbtEventRead(
    event,
    digest,
    () => service.readDbtTestFailureSample(event, invocationId),
    ['sample', invocationId]
  );
}
