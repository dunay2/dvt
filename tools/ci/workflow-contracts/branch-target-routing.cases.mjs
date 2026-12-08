/** Keep daily pull request feedback separate from release acceptance. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import yaml from 'js-yaml';

describe('pull request branch targets', () => {
  function workflow(name) {
    return yaml.load(readFileSync(`.github/workflows/${name}.yml`, 'utf8'));
  }

  test('all required release workflows target main by PR base', () => {
    for (const name of [
      'ci',
      'test',
      'contracts',
      'codeql',
      'pr-quality-gate',
      'dependency-review',
    ]) {
      assert.deepEqual(workflow(name).on.pull_request.branches, ['main'], name);
    }
    assert.deepEqual(workflow('release-candidate-integrity').on.pull_request_target.branches, [
      'main',
    ]);
    assert.deepEqual(workflow('release').on.push.branches, ['main']);
  });

  test('develop always checks the candidate merge diff through the fast existing checks', () => {
    const develop = workflow('develop');
    assert.deepEqual(Object.keys(develop.on), ['pull_request']);
    assert.deepEqual(develop.on.pull_request.branches, ['develop']);
    assert.equal(develop.on.pull_request.paths, undefined);
    assert.equal(develop.on.pull_request['paths-ignore'], undefined);
    assert.deepEqual(develop.permissions, { contents: 'read' });
    assert.equal(develop.concurrency['cancel-in-progress'], true);
    assert.deepEqual(Object.keys(develop.jobs), ['readiness']);
    const readiness = develop.jobs.readiness;
    assert.equal(readiness.name, 'Develop readiness');
    assert.equal(readiness.if, undefined);
    assert.equal(readiness.services, undefined);
    assert.equal(readiness.strategy, undefined);
    const setup = readiness.steps.find((step) => step.uses === './.github/actions/setup-node-pnpm');
    assert.deepEqual(setup?.with, { 'cache-turbo': 'false' });
    assert.deepEqual(readiness.env, {
      GIT_BASE: '${{ github.event.pull_request.base.sha }}',
      GIT_HEAD: '${{ github.sha }}',
    });
    assert.deepEqual(
      readiness.steps.flatMap((step) => step.run?.trim().split('\n') ?? []),
      [
        'git merge-base --is-ancestor "$GIT_BASE" "$GIT_HEAD"',
        'git diff --check "$GIT_BASE" "$GIT_HEAD" --',
        'pnpm --filter @dvt/crypto build',
        'node scripts/check-changed.cjs',
        'node --test tools/ci/workflow-pattern-parity.test.mjs',
        'node tools/ci/ci-tool-test-suite.mjs static',
      ]
    );
  });
});
