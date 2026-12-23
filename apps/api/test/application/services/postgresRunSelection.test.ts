import { parseExecutionSelection, type DvtOperationalRunWorkloadV1 } from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';

import { RunExecutionContextBindingUseCase } from '../../../src/application/services/RunExecutionContextBindingUseCase.js';

import {
  RUN_CONTEXT_REF,
  admission,
  authorizedContext,
  buildRunWorkload,
  command,
  dependencies,
  makeDelegate,
} from './dvtRunContext.test-support.js';

function output(
  id: string,
  relation = id,
  connectionId = 'warehouse-a'
): DvtOperationalRunWorkloadV1 {
  const base = buildRunWorkload();
  if (base.output.disposition !== 'table') throw new Error('Expected table');
  const connectionRef = { ...base.connectionRef, connectionId };
  return {
    ...base,
    connectionRef,
    graph: { ...base.graph, selectedNodeIds: ['source-a', id], selectedEdgeIds: ['source-' + id] },
    semantics: [{ ...base.semantics[0]!, transformNodeId: id }],
    output: {
      ...base.output,
      nodeId: id,
      target: { ...base.output.target, connectionRef, relation },
    },
  };
}

class Harness {
  readonly delegate = makeDelegate();
  readonly write = vi.fn(async () => ({ ok: true as const, ref: RUN_CONTEXT_REF }));
  readonly getConnection = vi.fn(async () => ({
    id: 'warehouse-a',
    name: 'Warehouse A',
    type: 'postgres' as const,
    database: 'analytics',
    credentialRef: 'postgres:warehouse-a',
    sourceObjects: [],
  }));
  readonly observe = vi.fn<NonNullable<Parameters<typeof dependencies>[0]['observe']>>(
    async ({ target }) => ({
      ok: true,
      predecessorToken: target.relation === 'b' ? 'b'.repeat(64) : null,
    })
  );
  readonly useCase = new RunExecutionContextBindingUseCase(
    dependencies({
      delegate: this.delegate,
      contextWriter: { write: this.write },
      getConnection: this.getConnection,
      observe: this.observe,
    })
  );
  readonly dispatch = this.delegate.execute;
  run(
    workloads: readonly DvtOperationalRunWorkloadV1[],
    nodeIds: string[],
    stepIds = nodeIds
  ): ReturnType<RunExecutionContextBindingUseCase['executeAdmitted']> {
    const admitted = admission(buildRunWorkload());
    const { plan } = admitted.materialized;
    const steps = workloads.map((stepTypeConfig, index) => ({
      ...plan.steps[0]!,
      stepId: stepIds[index]!,
      stepTypeConfig,
    }));
    const selection = parseExecutionSelection({ mode: 'explicit', nodeIds });
    return this.useCase.executeAdmitted({ ...command(), selection }, authorizedContext(), {
      ...admitted,
      materialized: { ...admitted.materialized, plan: { ...plan, steps } },
    });
  }
}

const roots = ['a', 'b', 'c'];
const selected = roots.map((id) => output(id));

describe('PostgreSQL Run selection', () => {
  it('binds three selected results once in one Run regardless of request order', async () => {
    const h = new Harness();
    expect(await h.run(selected, ['b', 'a', 'c'], roots)).toMatchObject({
      value: { kind: 'accepted' },
    });
    expect(h.getConnection).toHaveBeenCalledOnce();
    expect(h.observe).toHaveBeenCalledTimes(3);
    expect(h.write).toHaveBeenCalledOnce();
    expect(h.write).toHaveBeenCalledWith(
      expect.objectContaining({
        context: expect.objectContaining({
          pluginContexts: {
            'dvt-postgres': expect.objectContaining({
              publications: expect.arrayContaining(
                roots.map((id) =>
                  expect.objectContaining({
                    stepId: id,
                    schema: 'analytics',
                    relation: id,
                    expectedPredecessorToken: id === 'b' ? 'b'.repeat(64) : 'absent',
                  })
                )
              ),
            }),
          },
        }),
      })
    );
    expect(h.dispatch).toHaveBeenCalledOnce();
  });

  it.each([
    ['omitted root', selected, ['a', 'b'], roots],
    ['extra root', selected, [...roots, 'd'], roots],
    ['wrong step', selected, roots, ['a', 'b', 'd']],
    ['duplicate step', [output('a'), output('a', 'd')], ['a', 'b'], ['a', 'a']],
    ['duplicate target', [output('a'), output('b', 'a')], ['a', 'b'], ['a', 'b']],
    ['other connection', [output('a'), output('b', 'b', 'elsewhere')], ['a', 'b'], ['a', 'b']],
    [
      'other project',
      [output('a'), { ...output('b'), scope: { ...output('b').scope, projectId: 'foreign' } }],
      ['a', 'b'],
      ['a', 'b'],
    ],
    [
      'other revision',
      [output('a'), { ...output('b'), graph: { ...output('b').graph, draftRevision: 'old' } }],
      ['a', 'b'],
      ['a', 'b'],
    ],
    [
      'other Flow',
      [output('a'), { ...output('b'), graph: { ...output('b').graph, canvasId: 'other' } }],
      ['a', 'b'],
      ['a', 'b'],
    ],
    [
      'reads a sibling destination',
      [
        output('a'),
        {
          ...output('b'),
          targetProjection: {
            ...output('b').targetProjection,
            sourceSchemas: [
              {
                schema: 'analytics',
                table: 'a',
                columns: [{ name: 'id', postgresType: 'bigint' }],
              },
            ],
          },
        },
      ],
      ['a', 'b'],
      ['a', 'b'],
    ],
    ['over limit', [...selected, output('d')], [...roots, 'd'], [...roots, 'd']],
  ] satisfies [string, DvtOperationalRunWorkloadV1[], string[], string[]][])(
    'rejects %s before touching a provider',
    async (_name, workloads, selection, steps) => {
      const h = new Harness();
      expect(await h.run(workloads, [...selection], [...steps])).toMatchObject({
        value: { kind: 'plan_rejected' },
      });
      expect(h.getConnection).not.toHaveBeenCalled();
      expect(h.observe).not.toHaveBeenCalled();
      expect(h.write).not.toHaveBeenCalled();
      expect(h.dispatch).not.toHaveBeenCalled();
    }
  );

  it('does not dispatch a subset when the last target is unmanaged', async () => {
    const h = new Harness();
    h.observe
      .mockResolvedValueOnce({ ok: true, predecessorToken: null })
      .mockResolvedValueOnce({ ok: true, predecessorToken: null })
      .mockResolvedValueOnce({ ok: false, reason: 'unmanaged_target' });
    expect(await h.run(selected, roots)).toMatchObject({
      value: { cause: 'dvt_run_target_unmanaged' },
    });
    expect(h.observe).toHaveBeenCalledTimes(3);
    expect(h.write).not.toHaveBeenCalled();
    expect(h.dispatch).not.toHaveBeenCalled();
  });
});
