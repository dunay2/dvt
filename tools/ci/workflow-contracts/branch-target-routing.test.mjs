/** Keep daily pull request feedback separate from release acceptance. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import yaml from 'js-yaml';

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
    const trigger = workflow(name).on.pull_request;
    assert.deepEqual(trigger.branches, ['main'], name);
    assert.ok(trigger.types.includes('edited'), name);
  }
  const integrity = workflow('release-candidate-integrity').on.pull_request_target;
  assert.deepEqual(integrity.branches, ['main']);
  assert.ok(integrity.types.includes('edited'));
  assert.deepEqual(workflow('pr-labeler').on.pull_request_target.branches, ['main']);
  assert.deepEqual(workflow('release').on.push.branches, ['main']);
});

test('develop always checks the candidate merge diff through the fast existing checks', () => {
  const develop = workflow('develop');
  assert.deepEqual(Object.keys(develop.on), ['pull_request']);
  assert.deepEqual(develop.on.pull_request.branches, ['develop']);
  assert.ok(develop.on.pull_request.types.includes('edited'));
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
  const [checkout, diff, setup, validate] = readiness.steps;
  assert.equal(readiness.steps.length, 4);
  assert.match(checkout.uses, /^actions\/checkout@[a-f0-9]{40}$/u);
  assert.deepEqual(checkout.with, { 'fetch-depth': 2, 'persist-credentials': false });
  assert.equal(diff.run, 'git diff --check "$GIT_BASE" "$GIT_HEAD" --');
  assert.equal(setup.uses, './.github/actions/setup-node-pnpm');
  assert.equal(setup.with['cache-turbo'], 'false');
  assert.deepEqual(setup.with['install-args'].split(' '), [
    '--frozen-lockfile',
    '--prefer-offline',
    '--config.ignore-dep-scripts=true',
    '--filter=dvt',
    '--filter="[$GIT_BASE]..."',
  ]);
  assert.deepEqual(readiness.env, {
    GIT_BASE: '${{ github.event.pull_request.base.sha }}',
    GIT_HEAD: '${{ github.sha }}',
  });
  assert.equal(validate.run, 'node scripts/verify-develop.cjs "$GIT_BASE" "$GIT_HEAD"');
});
