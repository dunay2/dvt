/**
 * Owned concern: bind a Run publication sample to immutable evidence and authorized scope.
 * @baseline ADR-0066: A stable publication table is not historical row storage.
 * @decision Reuse the connection catalog, relational identity codec and token-bound query.
 * @consequence No Canvas state, guessed database, alternate query or result store is authoritative.
 * @version 1.0.0
 */
import {
  buildRelationalSourceObjectId,
  SOURCE_DATA_SAMPLE_DEFAULT_LIMIT,
  type DvtPostgresPublicationEvidence,
} from '@dvt/contracts';
import type { RunSnapshot } from '../../ports/runs';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type {
  IWarehouseSourceImportPort,
  IWarehouseSourceDataSampleQueryPort,
  SourceDataSample,
} from '../../ports/workspace';
import { classifyHttpError } from '../api/classifyHttpError';
import {
  WarehouseSourceDataSampleQueryError,
  type WarehouseSourceDataSampleQueryErrorReason,
} from '../workspace/workspaceErrors';

export type RunPublicationSampleFailure =
  WarehouseSourceDataSampleQueryErrorReason | 'auth-required' | 'access-denied';
export type RunPublicationSampleState =
  | { readonly kind: 'idle' | 'loading' | 'unavailable' }
  | { readonly kind: 'error'; readonly reason: RunPublicationSampleFailure }
  | { readonly kind: 'ready'; readonly sample: SourceDataSample };
export type RunPublicationSamplePorts = Readonly<{
  connections: Pick<IWarehouseSourceImportPort, 'listWarehouseConnections'>;
  samples: IWarehouseSourceDataSampleQueryPort;
}>;

function canReadOutput(snapshot: RunSnapshot, scope: WorkspaceScope): boolean {
  return (
    snapshot.status !== 'pending' &&
    snapshot.status !== 'unknown' &&
    snapshot.tenantId === scope.tenantId &&
    snapshot.projectId === scope.projectId &&
    snapshot.environment === scope.environmentId
  );
}

export function runPublicationRequest(
  snapshot: RunSnapshot,
  scope: WorkspaceScope,
  nodeId: string
): Readonly<{ identity: string; evidence: DvtPostgresPublicationEvidence }> | undefined {
  if (!canReadOutput(snapshot, scope)) return undefined;
  const evidence = snapshot.publications?.find((item) => item.publication.nodeId === nodeId);
  if (!evidence || evidence.environmentId !== scope.environmentId) return undefined;
  if (
    evidence.plan.planId !== snapshot.planId ||
    evidence.plan.planVersion !== snapshot.planVersion
  )
    return undefined;
  const identity = JSON.stringify([
    scope.tenantId,
    scope.projectId,
    scope.environmentId,
    snapshot.runId,
    snapshot.logicalAttemptId,
    nodeId,
    evidence.target,
    evidence.publication.token,
  ]);
  return { identity, evidence };
}

function publicationObjectId(
  evidence: DvtPostgresPublicationEvidence,
  connections: Awaited<
    ReturnType<RunPublicationSamplePorts['connections']['listWarehouseConnections']>
  >
): string {
  const { target } = evidence;
  const connection = connections.find((item) => item.id === target.connectionRef.connectionId);
  if (connection == null) throw new WarehouseSourceDataSampleQueryError('connection_not_found');
  if (connection.type !== target.connectionRef.provider)
    throw new WarehouseSourceDataSampleQueryError('unavailable');
  return buildRelationalSourceObjectId({
    kind: 'relation',
    relationType: 'table',
    catalog: connection.database,
    schema: target.schema,
    name: target.relation,
  });
}

export async function loadRunPublicationSample(
  evidence: DvtPostgresPublicationEvidence,
  ports: RunPublicationSamplePorts,
  isCurrent: () => boolean
): Promise<RunPublicationSampleState | null> {
  if (!isCurrent()) return null;
  try {
    const connections = await ports.connections.listWarehouseConnections();
    if (!isCurrent()) return null;
    const objectId = publicationObjectId(evidence, connections);
    const { connectionId } = evidence.target.connectionRef;
    const sample = await ports.samples.previewSourceObjectRows({
      connectionId,
      objectId,
      expectedPublicationToken: evidence.publication.token,
      limit: SOURCE_DATA_SAMPLE_DEFAULT_LIMIT,
    });
    if (sample.connectionId !== connectionId || sample.objectId !== objectId)
      throw new WarehouseSourceDataSampleQueryError('unavailable');
    return { kind: 'ready', sample };
  } catch (error) {
    return { kind: 'error', reason: classifyRunPublicationSampleFailure(error) };
  }
}
function classifyRunPublicationSampleFailure(error: unknown): RunPublicationSampleFailure {
  if (error instanceof WarehouseSourceDataSampleQueryError) return error.reason;
  const kind = classifyHttpError(error);
  return kind === 'auth-required' || kind === 'access-denied' ? kind : 'unavailable';
}
