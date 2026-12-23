/** A Run link carries its real model, workspace and file authority across Router navigation. */
import { expect, it } from 'vitest';
import { confirmedOutput } from './test/runPublicationFixture';
import type { RunSnapshot } from '../../ports/runs';
import { projectRunModelLinks, resolveModelOrigin } from './runModelNavigation';

const scope = { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' };
const snapshot: RunSnapshot = {
  runId: 'run',
  status: 'completed',
  tenantId: 'tenant',
  projectId: 'project',
  environment: 'dev',
  modelSelection: {
    binding: {
      schemaVersion: 'canvas-authoring-authority-binding.v1',
      canvasId: 'c / 1',
      authority: { kind: 'dbt-project-files', projectRoot: 'sql project' },
    },
    modelIds: ['model.demo.orders'],
  },
};
it('links to the recorded model and preserves special characters in its authority', () => {
  const [link] = projectRunModelLinks(snapshot, scope);
  const target = new URL(link!.href, 'http://localhost');
  expect(Object.fromEntries(target.searchParams)).toMatchObject({
    authority: 'dbt-project-files',
    canvasId: 'c / 1',
    projectRoot: 'sql project',
    model: 'model.demo.orders',
    tenant: 'tenant',
    project: 'project',
    environment: 'dev',
  });
});
it('returns to the recorded result or diagnostics for this model and scope', () => {
  const params = new URLSearchParams(projectRunModelLinks(snapshot, scope)[0]!.href.split('?')[1]);
  expect(resolveModelOrigin(snapshot, scope, params)).toBe('/runs/run?tab=result');
  const failed = { ...snapshot, status: 'failed' } as const;
  expect(resolveModelOrigin(failed, scope, params)).toBe('/runs/run?tab=diagnostics');
  expect(resolveModelOrigin({ ...snapshot, status: 'running' }, scope, params)).toBeNull();
  expect(resolveModelOrigin({ ...snapshot, runId: 'other' }, scope, params)).toBeNull();
  expect(resolveModelOrigin(snapshot, { ...scope, environmentId: 'prod' }, params)).toBeNull();
  params.set('model', 'another');
  expect(resolveModelOrigin(snapshot, scope, params)).toBeNull();
  expect(resolveModelOrigin(failed, scope, params)).toBeNull();
});

it.each(['running', 'cancelled'] as const)('returns to confirmed results on a %s Run', (status) => {
  const params = new URLSearchParams(projectRunModelLinks(snapshot, scope)[0]!.href.split('?')[1]);
  const partial = { ...snapshot, status, publications: [confirmedOutput('model.demo.orders')] };
  expect(resolveModelOrigin(partial, scope, params)).toBe('/runs/run?tab=result');
  expect(resolveModelOrigin({ ...snapshot, status }, scope, params)).toBeNull();
});

it('does not substitute a model from another project or a legacy run', () => {
  expect(projectRunModelLinks(snapshot, { ...scope, projectId: 'other' })).toEqual([]);
  expect(projectRunModelLinks({ runId: 'legacy', status: 'completed' }, scope)).toEqual([]);
});

it('omits a rejected model without discarding the other executed models', () => {
  const unavailable = new URLSearchParams({ unavailable: '1', model: 'model.demo.orders' });
  const multiple = {
    ...snapshot,
    modelSelection: {
      ...snapshot.modelSelection!,
      modelIds: ['model.demo.orders', 'model.demo.users'],
    },
  };
  expect(projectRunModelLinks(multiple, scope, unavailable).map((link) => link.modelId)).toEqual([
    'model.demo.users',
  ]);
  expect(projectRunModelLinks(snapshot, scope, unavailable)).toEqual([]);
  expect(projectRunModelLinks(snapshot, scope, new URLSearchParams('unavailable=1'))).toEqual([]);
});
