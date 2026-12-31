/** Owned concern: restrict dbt diagnostics to the selected event in the active workspace. */
import {
  dbtEventDiagnostic,
  DbtStepEvidenceSchema,
  DbtTestFailureSampleSchema,
  type DbtTestFailureSample,
  matchesDbtStepEvidence,
  type DbtStepEvidence,
} from '@dvt/contracts';
import type { SessionContextPort, WorkspaceScope } from '../../ports/sessionContext';
import type { RunEvent } from '../../types/engine';
import type { ApiClient } from '../api/createApiClient';
import { buildTenantScopeQuery } from './runsApiPayloads';

export function inEventScope(event: RunEvent, scope: WorkspaceScope): boolean {
  return (
    event.tenantId === scope.tenantId &&
    event.projectId === scope.projectId &&
    event.environmentId === scope.environmentId
  );
}

function parseEvidence(event: RunEvent, payload: unknown): DbtStepEvidence {
  const evidence = DbtStepEvidenceSchema.safeParse(payload).data;
  if (!evidence || !matchesDbtStepEvidence(event, evidence)) {
    throw new Error('DBT_EVIDENCE_UNAVAILABLE');
  }
  return evidence;
}

async function readEventDetail(
  client: ApiClient,
  session: SessionContextPort,
  event: RunEvent,
  resource: 'dbt-evidence' | 'dbt-failure-sample'
): Promise<unknown> {
  if (
    dbtEventDiagnostic(event)?.status !== 'available' ||
    !inEventScope(event, session.getWorkspaceScope())
  ) {
    throw new Error('DBT_EVENT_UNAVAILABLE');
  }
  const query = buildTenantScopeQuery(session, true);
  const path =
    '/runs/' +
    encodeURIComponent(event.runId) +
    '/events/' +
    event.runSeq +
    '/' +
    resource +
    '?' +
    query;
  const payload = await client.getJson<unknown>(path);
  if (!inEventScope(event, session.getWorkspaceScope())) throw new Error('DBT_EVENT_UNAVAILABLE');
  return payload;
}

export async function readDbtStepEvidence(
  client: ApiClient,
  session: SessionContextPort,
  event: RunEvent
): Promise<DbtStepEvidence> {
  return parseEvidence(event, await readEventDetail(client, session, event, 'dbt-evidence'));
}
export async function readDbtTestFailureSample(
  client: ApiClient,
  session: SessionContextPort,
  event: RunEvent,
  invocationId: string
): Promise<DbtTestFailureSample> {
  const raw = await readEventDetail(client, session, event, 'dbt-failure-sample');
  const sample = DbtTestFailureSampleSchema.safeParse(raw).data;
  if (sample?.invocationId !== invocationId) throw new Error('DBT_SAMPLE_UNAVAILABLE');
  return sample;
}
