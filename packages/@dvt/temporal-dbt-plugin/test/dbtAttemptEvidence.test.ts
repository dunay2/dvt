/** Prove diagnostic publication and step execution settle independently. */
import type { DbtStepEvidence, StepArtifactRef } from '@dvt/contracts';
import { expect, it, vi } from 'vitest';

import { DbtTestAssertionFailure } from '../src/dbtCliFailures.js';
import { DbtCliPluginRunner } from '../src/DbtCliPluginRunner.js';

import { INPUT, createRuntimeProfileMaterializer } from './dbtRunnerFixture.js';

it('does not disclose private provider errors from bundle resolution', async () => {
  const runner = new DbtCliPluginRunner({
    bundleReader: { read: vi.fn() },
    materializeProject: async () => {
      throw new Error('postgres://account:password@disk/private.sql');
    },
    materializeRuntimeProfile: createRuntimeProfileMaterializer(),
    diagnostics: { publish: vi.fn(), activityAttempt: () => 1 },
  });
  const result = await runner.execute(INPUT);
  expect(result.failureReason).toBe('DBT_PROJECT_BUNDLE_READ_FAILED');
  expect(JSON.stringify(result)).not.toMatch(/postgres:|password|private/iu);
});

const sha256 = 'd'.repeat(64);
const reference = {
  artifactKind: 'dbt-step-diagnostics.v1',
  storageUri: 'cas:sha256:' + sha256,
  sha256,
  sizeBytes: 500,
};

it.each([
  ['FAILED', 'error'],
  ['COMPLETED', 'info'],
] as const)(
  'keeps bounded native events for parameterized attempts, outcome=%s',
  async (outcome, level) => {
    const publish = vi.fn(async (_item: DbtStepEvidence) => reference);
    const vars = '{"include_fee":false,"market":"private-parameter"}';
    const invocation = vi.fn();
    const runner = new DbtCliPluginRunner({
      bundleReader: { read: vi.fn() },
      materializeProject: async () => ({ projectDir: '/private', cleanup: async () => undefined }),
      materializeRuntimeProfile: createRuntimeProfileMaterializer(),
      runCommand: async (_file, args, options) => {
        invocation(args);
        options.diagnostics?.write(
          JSON.stringify({
            info: {
              level,
              ts: '2026-12-20T13:41:54.292930Z',
              code: 'Q012',
              name: 'LogModelResult',
              msg: vars,
            },
            data: { sql: 'select sensitive', password: 'credential', vars },
          }) + '\n'
        );
        if (outcome === 'FAILED') throw new Error('private command ' + vars);
        return { stdout: '', stderr: '' };
      },
      diagnostics: { publish, activityAttempt: () => 1 },
    });
    const result = await runner.execute({
      ...INPUT,
      pluginContext: { ...INPUT.pluginContext, dbtVariablesJson: vars },
    });
    const args = invocation.mock.calls[0]?.[0] as readonly string[];
    expect(args[args.indexOf('--log-level') + 1]).toBe('info');
    expect(args[args.indexOf('--log-level-file') + 1]).toBe('none');
    expect(args).toContain('--no-print');
    expect(args[args.indexOf('--vars') + 1]).toBe(vars);
    const receipt = publish.mock.calls[0]?.[0];
    expect(receipt?.outcome).toBe(outcome);
    expect(receipt?.observations.events).toMatchObject([{ name: 'LogModelResult' }]);
    expect(JSON.stringify({ receipt, result })).not.toMatch(
      /include_fee|private|select sensitive|credential|password/iu
    );
  }
);

function makeRunner(
  publish: (evidence: DbtStepEvidence) => Promise<StepArtifactRef>,
  fail = false
): DbtCliPluginRunner {
  let attempt = 0;
  return new DbtCliPluginRunner({
    bundleReader: { read: vi.fn() },
    materializeProject: async () => ({ projectDir: '/private', cleanup: async () => undefined }),
    materializeRuntimeProfile: createRuntimeProfileMaterializer(),
    runCommand: async (_file, _args, options) => {
      options.diagnostics?.write('forbidden text\n');
      if (fail) throw new DbtTestAssertionFailure(3);
      return { stdout: 'private', stderr: 'private' };
    },
    diagnostics: { publish, activityAttempt: () => ++attempt },
  });
}
it('binds distinct evidence to the exact execution attempt without echoing the profile', async () => {
  const publish = vi.fn(async (_item: DbtStepEvidence) => reference);
  const runner = makeRunner(publish);
  for (const activityAttempt of [1, 2]) {
    const result = await runner.execute(INPUT);
    expect(result).toMatchObject({
      status: 'COMPLETED',
      diagnostic: { status: 'available', artifactRef: reference, activityAttempt },
    });
    const receipt = publish.mock.calls.at(-1)?.[0];
    expect(receipt).toMatchObject({
      activityAttempt,
      runId: 'run-1',
      logicalAttemptId: 1,
      stepId: INPUT.step.stepId,
      planId: 'plan-1',
      command: 'run',
      observations: { malformed: 1 },
    });
    expect(JSON.stringify(receipt)).not.toMatch(
      /forbidden|private|DBT_PROFILES_DIR|credential|projectBundle/iu
    );
  }
});

it.each([false, true])(
  'keeps canonical outcome when diagnostic storage fails, failure=%s',
  async (fail) => {
    const runner = makeRunner(async () => {
      throw new Error('private storage');
    }, fail);
    const result = await runner.execute(INPUT);
    expect(result.diagnostic).toEqual({ status: 'unavailable' });
    expect(result.status).toBe(fail ? 'FAILED' : 'COMPLETED');
    if (fail) expect(result.failureReason).toBe('DBT_TEST_ASSERTION_FAILED');
    expect(JSON.stringify(result)).not.toContain('private');
  }
);
