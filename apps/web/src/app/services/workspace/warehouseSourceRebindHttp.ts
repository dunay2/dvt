/** The transport owns status translation and receipt validation. */
import { RebindWarehouseSourceResultSchema } from '@dvt/contracts';
import type { SourceRebindCommand, SourceRebindOutcome } from '../../ports/warehouseSourceRebind';
import { sameWorkspaceScopeIdentity } from '../session/workspaceScopeSelectionPort';
import type { ApiClient } from '../api/createApiClient';
import type { WorkspaceHttpScope } from './workspaceHttpScope';

const rejected: Partial<Record<number, SourceRebindOutcome>> = {
  401: { kind: 'denied' },
  403: { kind: 'denied' },
  404: { kind: 'missing' },
  409: { kind: 'conflict' },
  412: { kind: 'stale' },
  422: { kind: 'incompatible' },
};

function readReceipt(payload: unknown, { nodeId, body }: SourceRebindCommand): SourceRebindOutcome {
  const parsed = RebindWarehouseSourceResultSchema.safeParse(payload);
  if (!parsed.success || parsed.data.nodeId !== nodeId) return { kind: 'unknown' };
  const ref = parsed.data.connectedSourceRef;
  if (
    ref.connectionRef.connectionId !== body.connectionId ||
    ref.sourceObjectId !== body.sourceObjectId
  )
    return { kind: 'unknown' };
  return { kind: 'saved', receipt: parsed.data };
}

export async function requestSourceRebind(
  client: Pick<ApiClient, 'requestRaw'>,
  scope: WorkspaceHttpScope,
  command: SourceRebindCommand
): Promise<SourceRebindOutcome> {
  if (!sameWorkspaceScopeIdentity(scope, command.scope)) return { kind: 'stale' };
  const url = `/workspace/sources/${encodeURIComponent(command.nodeId)}/binding?${new URLSearchParams(scope)}`;
  try {
    const response = await client.requestRaw(url, {
      method: 'PATCH',
      headers: { 'If-Match': `"${command.expectedRevision}"` },
      jsonBody: command.body,
    });
    if (!response.ok) return rejected[response.status] ?? { kind: 'unknown' };
    return readReceipt(await response.json(), command);
  } catch {
    return { kind: 'unknown' };
  }
}
