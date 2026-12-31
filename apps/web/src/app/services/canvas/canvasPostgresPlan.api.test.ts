// @vitest-environment jsdom
/** Only exact scoped target identities may cross the Canvas plan endpoint. */
import { CanvasPostgresPlanSubjectSchema } from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { ICanvasPostgresPlanPort } from '../../ports/canvasTransformSql';
import { createApiClientHarness } from '../workspace/workspaceApiClient.test.harness';
import {
  buildWorkspaceScope,
  installWorkspaceScopeHarness,
  setWorkspaceScope,
} from '../workspace/workspaceScope.test.harness';
import { createApiCanvasTransformSqlQueryPort } from './canvasTransformSql.api';

installWorkspaceScopeHarness();
const subject = CanvasPostgresPlanSubjectSchema.parse({
  canvasId: 'canvas/a',
  transformNodeId: 'model/a',
  draftRevision: 'v7',
  semanticPlanSha256: 'a'.repeat(64),
  provenanceSha256: 'b'.repeat(64),
  sqlSha256: 'c'.repeat(64),
});
const requestId = '32ebf629-497b-4101-8243-100ff66735c4';
const receipt = {
  schemaVersion: 'canvas-postgres-plan.v1',
  requestId,
  subject,
  scope: buildWorkspaceScope(),
  connectionRef: { schemaVersion: 'connection-ref.v1', provider: 'postgres', connectionId: 'pg' },
  explain: 'FORMAT JSON',
  observation: {
    observedAt: '2026-12-20T12:15:00.000Z',
    serverVersion: '160002',
    settings: { randomPageCost: 4, seqPageCost: 1 },
    original: {
      sqlSha256: subject.sqlSha256,
      planSha256: 'd'.repeat(64),
      operators: [{ kind: 'Result', depth: 0, estimatedRows: 1, totalCost: 1 }],
    },
  },
};

type PlanHarness = ReturnType<typeof createApiClientHarness> &
  Readonly<{ plans: ICanvasPostgresPlanPort }>;

function build(value: unknown): PlanHarness {
  setWorkspaceScope(buildWorkspaceScope());
  const h = createApiClientHarness({
    getJson: async <T>() => [value] as T,
    postJson: async <_P, R>() => value as R,
  });
  const { plans } = createApiCanvasTransformSqlQueryPort(h.apiClient, { record: vi.fn() });
  if (!plans) throw new Error('Missing target plan port.');
  return { ...h, plans };
}

describe('Canvas target plan adapter', () => {
  it('passes the URL-encoded target and fingerprints only', async () => {
    const h = build(receipt);
    expect(await h.plans.list(subject)).toEqual([receipt]);
    const path = '/workspace/graph/canvases/canvas%2Fa/transforms/model%2Fa/sql/plans?';
    const { canvasId, transformNodeId, ...expected } = subject;
    const [query] = h.getJson.mock.calls[0]!;
    expect(query.startsWith(path)).toBe(true);
    expect(Object.fromEntries(new URLSearchParams(query.slice(path.length)))).toEqual({
      ...buildWorkspaceScope(),
      ...expected,
    });
    expect(await h.plans.record({ ...subject, requestId })).toEqual(receipt);
    expect(h.postJson).toHaveBeenCalledExactlyOnceWith(
      path + new URLSearchParams(buildWorkspaceScope()),
      { ...expected, requestId }
    );
  });
  it.each([
    { subject: { ...subject, draftRevision: 'new' } },
    { subject: { ...subject, relationId: 'elsewhere' } },
    { scope: buildWorkspaceScope({ projectId: 'other' }) },
    { sql: 'private' },
    { observation: { ...receipt.observation, readable: receipt.observation.original } },
  ])('rejects stale and unsafe evidence', async (change) => {
    const h = build({ ...receipt, ...change });
    await expect(h.plans.list(subject)).rejects.toThrow();
    await expect(h.plans.record({ ...subject, requestId })).rejects.toThrow();
  });
  it('rejects mismatched request keys and scope changes in flight', async () => {
    const h = build(receipt);
    await expect(h.plans.record({ ...subject, requestId: crypto.randomUUID() })).rejects.toThrow();
    const pending = h.plans.list(subject);
    setWorkspaceScope(buildWorkspaceScope({ environmentId: 'production' }));
    await expect(pending).rejects.toThrow();
  });
});
