import { it, expect, vi } from 'vitest';
import { requestSourceRebind } from './warehouseSourceRebindHttp';

const scope = { tenantId: 'tenant', projectId: 'test', environmentId: 'dev' };
const body = {
  schemaVersion: 'source-rebind-request.v1',
  connectionId: 'warehouse',
  sourceObjectId: 'relation/xyz',
  idempotencyKey: 'request',
} as const;
const command = { nodeId: 'source/1', expectedRevision: 'abc', body, scope };
const receipt = {
  schemaVersion: 'source-rebind-result.v1',
  nodeId: 'source/1',
  draftRevision: 'xyz',
  connectedSourceRef: {
    schemaVersion: 'connected-source-ref.v1',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      provider: 'postgres',
      connectionId: 'warehouse',
    },
    sourceObjectId: 'relation/xyz',
  },
};

it('binds only the captured workspace and validates the receipt', async () => {
  const requestRaw = vi.fn().mockResolvedValue(Response.json(receipt));
  await expect(requestSourceRebind({ requestRaw }, scope, command)).resolves.toEqual({
    kind: 'saved',
    receipt,
  });
  expect(requestRaw).toHaveBeenCalledWith(
    '/workspace/sources/source%2F1/binding?tenantId=tenant&projectId=test&environmentId=dev',
    { method: 'PATCH', headers: { 'If-Match': '"abc"' }, jsonBody: body }
  );
  await expect(
    requestSourceRebind({ requestRaw }, { ...scope, environmentId: 'prod' }, command)
  ).resolves.toEqual({ kind: 'stale' });
  expect(requestRaw).toHaveBeenCalledTimes(1);
});

it.each([
  [401, 'denied'],
  [403, 'denied'],
  [404, 'missing'],
  [409, 'conflict'],
  [412, 'stale'],
  [422, 'incompatible'],
  [503, 'unknown'],
] as const)('translates %s behind the port', async (status, kind) => {
  const requestRaw = vi.fn().mockResolvedValue(new Response(null, { status }));
  expect(await requestSourceRebind({ requestRaw }, scope, command)).toEqual({ kind });
});

it.each([
  {},
  { ...receipt, nodeId: 'other' },
  { ...receipt, connectedSourceRef: { ...receipt.connectedSourceRef, sourceObjectId: 'other' } },
])('rejects a foreign or incomplete receipt', async (response) => {
  const requestRaw = vi.fn().mockResolvedValue(Response.json(response));
  expect(await requestSourceRebind({ requestRaw }, scope, command)).toEqual({ kind: 'unknown' });
});
