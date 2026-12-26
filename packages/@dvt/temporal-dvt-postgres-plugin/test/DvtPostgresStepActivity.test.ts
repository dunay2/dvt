import {
  DvtOperationalPreviewWorkloadV1Schema,
  parseDvtPostgresPluginContext,
} from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';

import {
  DVT_POSTGRES_PLUGIN_ID,
  type DvtPostgresPluginExecutionInput,
  DvtPostgresStepActivity,
  createDvtPostgresPluginProfile,
} from '../src/index.js';

import {
  buildDvtWorkload,
  buildDvtSinkWorkload,
  buildRunExecutionContext,
  buildStep,
  buildStepContext,
} from './dvtPostgresPluginFixture.js';

function modifiedContext(fault: string): ReturnType<typeof buildRunExecutionContext> {
  const table = buildDvtWorkload();
  const sink = buildDvtSinkWorkload();
  const context = buildRunExecutionContext(fault === 'extra sibling' ? [table] : [table, sink]);
  const plugin = parseDvtPostgresPluginContext(context.pluginContexts['dvt-postgres']);
  const publications = plugin.publications;
  if (fault === 'missing sibling')
    publications.splice(
      publications.findIndex((entry) => entry.stepId === 'sink-a'),
      1
    );
  if (fault === 'extra sibling') {
    const pair = buildRunExecutionContext([table, sink]);
    const extra = parseDvtPostgresPluginContext(pair.pluginContexts['dvt-postgres']);
    publications.push(extra.publications.find((entry) => entry.stepId === 'sink-a')!);
  }
  if (fault === 'swapped tokens') {
    const [a, b] = publications;
    [a!.publicationToken, b!.publicationToken] = [b!.publicationToken, a!.publicationToken];
  }
  if (fault === 'changed predecessor') publications[0]!.expectedPredecessorToken = 'absent';

  return { ...context, pluginContexts: { 'dvt-postgres': plugin } };
}

describe('DvtPostgresStepActivity', () => {
  it('registers only the governed DVT PostgreSQL step kind', () => {
    const profile = createDvtPostgresPluginProfile({
      runExecutionContextReader: { resolve: vi.fn() },
      runner: { execute: vi.fn() },
    });

    expect(profile.pluginId).toBe(DVT_POSTGRES_PLUGIN_ID);
    expect([...profile.stepActivitiesByKind.keys()]).toEqual(['DVT_POSTGRES_OPERATIONAL_WORKLOAD']);
  });

  it('resolves the frozen context and delegates one valid Run workload', async () => {
    const runExecutionContext = buildRunExecutionContext();
    const resolve = vi.fn(async () => runExecutionContext);
    const execute = vi.fn(async () => ({ stepId: 'transform-a', status: 'COMPLETED' as const }));
    const activity = new DvtPostgresStepActivity({
      runExecutionContextReader: { resolve },
      runner: { execute },
    });
    const step = buildStep();
    const context = buildStepContext();

    await expect(activity.execute(step, context)).resolves.toEqual({
      stepId: 'transform-a',
      status: 'COMPLETED',
    });
    expect(resolve).toHaveBeenCalledWith(context.runContext.runExecutionContextRef);
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        step,
        runExecutionContext,
        pluginContext: expect.objectContaining({
          publicationToken: parseDvtPostgresPluginContext(
            runExecutionContext.pluginContexts['dvt-postgres']
          ).publications[0]!.publicationToken,
        }),
      })
    );
  });

  it('looks up each step by publication identity when the context is reordered', async () => {
    const table = buildDvtWorkload();
    const sink = buildDvtSinkWorkload();
    const context = buildRunExecutionContext([table, sink]);
    const plugin = parseDvtPostgresPluginContext(context.pluginContexts['dvt-postgres']);
    const reversed = { ...plugin, publications: plugin.publications.slice().reverse() };
    const execute = vi.fn(async ({ step }: DvtPostgresPluginExecutionInput) => ({
      stepId: step.stepId,
      status: 'COMPLETED' as const,
    }));
    const activity = new DvtPostgresStepActivity({
      runExecutionContextReader: {
        resolve: async () => ({ ...context, pluginContexts: { 'dvt-postgres': reversed } }),
      },
      runner: { execute },
    });
    for (const step of [buildStep(), { ...buildStep(sink), stepId: 'sink-a' }]) {
      await activity.execute(step, buildStepContext());
      const matched = plugin.publications.find((entry) => entry.stepId === step.stepId)!;
      expect(execute).toHaveBeenLastCalledWith(
        expect.objectContaining({
          pluginContext: {
            credentialRef: plugin.credentialRef,
            publicationToken: matched.publicationToken,
            expectedPredecessorToken: matched.expectedPredecessorToken,
            sourcePublications: [],
          },
        })
      );
    }
  });

  it('uses the predecessor of an in-place publication without creating a self dependency', async () => {
    const workload = buildDvtWorkload();
    workload.targetProjection.sourceSchemas = [
      {
        schema: 'analytics',
        table: 'orders_result',
        columns: [{ name: 'id', postgresType: 'bigint' }],
      },
    ];
    const context = buildRunExecutionContext([workload]);
    const execute = vi.fn(async ({ step }: DvtPostgresPluginExecutionInput) => ({
      stepId: step.stepId,
      status: 'COMPLETED' as const,
    }));
    const activity = new DvtPostgresStepActivity({
      runExecutionContextReader: { resolve: async () => context },
      runner: { execute },
    });
    const step = buildStep(workload);
    await activity.execute(step, buildStepContext());
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        pluginContext: expect.objectContaining({
          sourcePublications: [],
          expectedPredecessorToken: 'd'.repeat(64),
        }),
      })
    );
    await expect(
      activity.execute({ ...step, dependsOn: [step.stepId] }, buildStepContext())
    ).rejects.toThrow('DVT_PUBLICATION_DEPENDENCIES_INVALID');
    expect(execute).toHaveBeenCalledOnce();
  });

  it('validates a mandatory sibling without inventing a physical input', async () => {
    const source = buildDvtWorkload();
    const sink = { ...buildDvtSinkWorkload(), requiredPublications: ['transform-a'] };
    const context = buildRunExecutionContext([source, sink]);
    const execute = vi.fn(async ({ step }: DvtPostgresPluginExecutionInput) => ({
      stepId: step.stepId,
      status: 'COMPLETED' as const,
    }));
    const activity = new DvtPostgresStepActivity({
      runExecutionContextReader: { resolve: async () => context },
      runner: { execute },
    });
    const step = { ...buildStep(sink), stepId: 'sink-a' };
    await activity.execute({ ...step, dependsOn: ['transform-a'] }, buildStepContext());
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        pluginContext: expect.objectContaining({ sourcePublications: [] }),
      })
    );
    await expect(activity.execute({ ...step, dependsOn: [] }, buildStepContext())).rejects.toThrow(
      'DVT_PUBLICATION_DEPENDENCIES_INVALID'
    );
    expect(execute).toHaveBeenCalledOnce();
  });

  it('passes the matching publication token for each managed input', async () => {
    const source = buildDvtWorkload();
    const sink = { ...buildDvtSinkWorkload(), requiredPublications: ['transform-a'] };
    sink.targetProjection.sourceSchemas = [
      {
        schema: 'analytics',
        table: 'orders_result',
        columns: [{ name: 'id', postgresType: 'bigint' }],
      },
    ];
    const context = buildRunExecutionContext([source, sink]);
    const plugin = parseDvtPostgresPluginContext(context.pluginContexts['dvt-postgres']);
    const execute = vi.fn(async ({ step }: DvtPostgresPluginExecutionInput) => ({
      stepId: step.stepId,
      status: 'COMPLETED' as const,
    }));
    const activity = new DvtPostgresStepActivity({
      runExecutionContextReader: { resolve: async () => context },
      runner: { execute },
    });
    const step = { ...buildStep(sink), stepId: 'sink-a', dependsOn: ['transform-a'] };
    await activity.execute(step, buildStepContext());
    const producer = plugin.publications.find((entry) => entry.stepId === 'transform-a')!;
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        pluginContext: expect.objectContaining({
          sourcePublications: [
            {
              schema: producer.schema,
              relation: producer.relation,
              publicationToken: producer.publicationToken,
            },
          ],
        }),
      })
    );

    for (const dependsOn of [[], ['missing'], ['transform-a', 'transform-a'], ['sink-a']]) {
      await expect(activity.execute({ ...step, dependsOn }, buildStepContext())).rejects.toThrow(
        'DVT_PUBLICATION_DEPENDENCIES_INVALID'
      );
    }
    await expect(
      activity.execute({ ...buildStep(), dependsOn: ['sink-a'] }, buildStepContext())
    ).rejects.toThrow('DVT_PUBLICATION_DEPENDENCIES_INVALID');
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it.each([
    'missing sibling',
    'extra sibling',
    'swapped tokens',
    'changed predecessor',
    'other workload',
    'other step',
    'other Run',
    'other plan',
  ] as const)('rejects %s before running SQL', async (fault) => {
    const context = modifiedContext(fault);
    const table = buildDvtWorkload();
    const execute = vi.fn();
    const activity = new DvtPostgresStepActivity({
      runExecutionContextReader: { resolve: async () => context },
      runner: { execute },
    });
    const job = buildStepContext();
    const step = buildStep(
      fault === 'other workload'
        ? { ...table, graph: { ...table.graph, draftRevision: 'revision-2' } }
        : table
    );
    const runContext = { ...job.runContext, runId: fault === 'other Run' ? 'run-b' : 'run-a' };
    if (fault === 'other plan')
      runContext.runExecutionContextRef = {
        ...runContext.runExecutionContextRef!,
        planId: 'plan-b',
      };
    await expect(
      activity.execute(fault === 'other step' ? { ...step, stepId: 'sink-a' } : step, {
        ...job,
        runContext,
      })
    ).rejects.toMatchObject({ nonRetryable: true });
    expect(execute).not.toHaveBeenCalled();
  });

  it.each(['preview', 'retired-v2', 'retired-inner-profile'] as const)(
    'rejects %s before context reads or provider effects',
    async (invalid) => {
      const resolve = vi.fn();
      const execute = vi.fn();
      const activity = new DvtPostgresStepActivity({
        runExecutionContextReader: { resolve },
        runner: { execute },
      });
      const run = buildDvtWorkload();
      const {
        schemaDigestSha256: _digest,
        sourceSchemas: _sourceSchemas,
        ...targetProjection
      } = run.targetProjection;
      const preview = DvtOperationalPreviewWorkloadV1Schema.parse({
        schemaVersion: run.schemaVersion,
        executionIntent: 'preview',
        scope: run.scope,
        graph: run.graph,
        semantics: run.semantics,
        connectionRef: run.connectionRef,
        targetProjection,
        output: { kind: 'ephemeral-preview', nodeId: run.output.nodeId },
      });
      const rejected = {
        preview,
        'retired-v2': { ...run, schemaVersion: 'dvt-operational-workload.v2' },
        'retired-inner-profile': {
          ...run,
          targetProjection: {
            ...run.targetProjection,
            profileId: 'dvt.vtx2.postgres.inner-join.v1',
          },
        },
      };

      await expect(
        activity.execute(buildStep(rejected[invalid]), buildStepContext())
      ).rejects.toMatchObject({
        nonRetryable: true,
        message: 'DVT_RUN_WORKLOAD_V1_REQUIRED:transform-a',
      });
      expect(resolve).not.toHaveBeenCalled();
      expect(execute).not.toHaveBeenCalled();
    }
  );

  it('rejects a missing server-owned context before provider effects', async () => {
    const resolve = vi.fn();
    const execute = vi.fn();
    const activity = new DvtPostgresStepActivity({
      runExecutionContextReader: { resolve },
      runner: { execute },
    });
    const context = buildStepContext();
    const contextWithoutRef = {
      ...context,
      runContext: { ...context.runContext, runExecutionContextRef: undefined },
    };

    await expect(activity.execute(buildStep(), contextWithoutRef)).rejects.toMatchObject({
      nonRetryable: true,
      message: 'RUN_EXECUTION_CONTEXT_REQUIRED:transform-a',
    });
    expect(resolve).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });
});
