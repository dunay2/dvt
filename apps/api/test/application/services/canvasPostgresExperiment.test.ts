/** Exercise command admission and persistence failures through a real protected JOIN. */
import { describe, expect, it, vi } from 'vitest';

import { CanvasPostgresExperimentService } from '../../../src/application/services/canvasPostgresExperiment.js';
import { experimentFixture } from '../../integration/sqlReadProof/experiment.fixture.js';

const url = 'postgres://localhost/proof';
type Ports = ConstructorParameters<typeof CanvasPostgresExperimentService>[0];

async function prepare(): Promise<{
  service: CanvasPostgresExperimentService;
  ports: Ports;
  f: Awaited<ReturnType<typeof experimentFixture>>;
}> {
  const f = await experimentFixture(url);
  const ports: Ports = {
    ...f,
    authorizer: {
      authorize: async (_principal, action) => ({
        ok: true as const,
        context: { ...f.context, action: action.action },
      }),
    },
    artifacts: { publish: vi.fn(), verify: vi.fn() },
    store: {
      list: vi.fn().mockResolvedValue([]),
      find: vi.fn().mockResolvedValue(null),
      reserve: vi.fn(),
      advance: vi.fn(),
    },
    probe: { measure: vi.fn(), statement: vi.fn((sql: string) => sql) },
  };
  return { f, ports, service: new CanvasPostgresExperimentService(ports) };
}

describe('CanvasPostgresExperiment', () => {
  it('requires SQL execution authority even to recover measurements', async () => {
    const { f, ports, service } = await prepare();
    vi.spyOn(ports.authorizer, 'authorize').mockResolvedValue({
      ok: false,
      reason: 'ACTION_NOT_GRANTED',
    });
    await expect(service.measure(f.request, f.context)).rejects.toMatchObject({
      reason: 'access_denied',
    });
    await expect(service.list(f.request.subject, f.context)).rejects.toMatchObject({
      reason: 'access_denied',
    });
    expect(ports.store.list).not.toHaveBeenCalled();
    expect(ports.artifacts.publish).not.toHaveBeenCalled();
    expect(ports.probe.measure).not.toHaveBeenCalled();
  });
  it('rejects stale subjects and forged statements before any artifact or measurement', async () => {
    const { f, ports, service } = await prepare();
    const forged = { ...f.request, sql: 'SELECT current_user' };
    await expect(service.measure(forged, f.context)).rejects.toThrow();
    const subject = { ...f.request.subject, draftRevision: 'obsolete' };
    await expect(service.measure({ ...f.request, subject }, f.context)).rejects.toMatchObject({
      reason: 'binding_changed',
    });
    expect(ports.probe.measure).not.toHaveBeenCalled();
    expect(ports.artifacts.publish).not.toHaveBeenCalled();
  });
  it('cannot start if history is unavailable or if an artifact is inaccessible', async () => {
    const { f, ports, service } = await prepare();
    vi.mocked(ports.store.find).mockRejectedValueOnce(new Error('offline'));
    await expect(service.measure(f.request, f.context)).rejects.toThrow();
    vi.mocked(ports.artifacts.publish).mockRejectedValue(new Error('missing'));
    await expect(service.measure(f.request, f.context)).rejects.toMatchObject({
      reason: 'artifact_unavailable',
    });
    expect(ports.probe.measure).not.toHaveBeenCalled();
  });
});
