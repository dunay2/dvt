/** Verify the Code Quality aggregate against the recorded producer outcomes. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import yaml from 'js-yaml';

const workflow = yaml.load(readFileSync('.github/workflows/ci.yml', 'utf8'));
const aggregate = workflow.jobs['code-quality-required'];
const staticJobs = ['ci-tool-contracts', 'detect-affected'];
const releaseJobs = [...staticJobs, 'ci-tool-executable-contracts', 'full-ci'];
const publish = { event: 'push', required: [...releaseJobs, 'markdown-lint'] };
const dispatch = { event: 'workflow_dispatch', required: releaseJobs };
const dispatchMarkdown = { ...dispatch, markdown: true, required: publish.required };
const changedPR = {
  event: 'pull_request',
  changed: true,
  executable: true,
  required: [...staticJobs, 'ci-tool-executable-contracts', 'affected-preflight'],
};
const draftPR = { event: 'pull_request', changed: true, draft: true, required: staticJobs };
const unchangedPR = { event: 'pull_request', required: [...staticJobs, 'no-affected-workspaces'] };

function outcomes({ changed = false, executable = false, required }) {
  const jobs = Object.fromEntries(
    aggregate.needs.map((name) => [
      name,
      { result: required.includes(name) ? 'success' : 'skipped' },
    ])
  );
  jobs['detect-affected'].outputs = {
    any_changed: String(changed),
    ci_tool_executable_contracts_relevant: String(executable),
  };
  return jobs;
}

function failures(scenario, job, result) {
  const jobs = outcomes(scenario);
  if (job) {
    if (result === undefined) delete jobs[job];
    else jobs[job].result = result;
  }
  const errors = [];
  runInNewContext(
    aggregate.steps[0].with.script.replace('${{ toJSON(needs) }}', JSON.stringify(jobs)),
    {
      core: { setFailed: (error) => errors.push(error) },
      context: {
        eventName: scenario.event,
        payload: {
          pull_request: { draft: scenario.draft ?? false },
          inputs: { run_markdown_lint: String(scenario.markdown ?? false) },
        },
      },
    }
  );
  return errors;
}

test('code quality reruns on candidate, review-state and base changes', () => {
  assert.deepEqual(workflow.on.pull_request.types, [
    'opened',
    'synchronize',
    'reopened',
    'ready_for_review',
    'converted_to_draft',
    'edited',
  ]);
  assert.equal(workflow.concurrency['cancel-in-progress'], true);
  assert.match(workflow.concurrency.group, /github\.event\.pull_request\.number/u);
  for (const job of [
    'ci-tool-executable-contracts',
    'affected-preflight',
    'no-affected-workspaces',
  ]) {
    assert.match(workflow.jobs[job].if, /github\.event\.pull_request\.draft/u);
  }
});

test('code quality aggregate always inspects all seven producers', () => {
  assert.equal(aggregate.name, 'Code Quality Required for Merge');
  assert.deepEqual(aggregate.needs, [
    ...staticJobs,
    'ci-tool-executable-contracts',
    'affected-preflight',
    'no-affected-workspaces',
    'full-ci',
    'markdown-lint',
  ]);
  assert.match(aggregate.if, /^always\(\) && .*startsWith\(github.head_ref, 'hotfix\/'\)/u);
});

test('each supported delivery event accepts its required evidence', () => {
  for (const scenario of [draftPR, changedPR, unchangedPR, publish, dispatch, dispatchMarkdown]) {
    assert.deepEqual(failures(scenario), []);
  }
  assert.notEqual(failures(draftPR, 'affected-preflight', 'success').length, 0);
  assert.notEqual(failures({ ...dispatch, event: 'schedule' }).length, 0);
});

function assertRequiredProducer(scenario, job) {
  for (const result of ['skipped', 'failure', 'cancelled', undefined]) {
    assert.notEqual(
      failures(scenario, job, result).length,
      0,
      [scenario.event, job, String(result)].join(' / ')
    );
  }
}

test('a skipped, failed, cancelled or missing required producer blocks acceptance', () => {
  for (const scenario of [changedPR, publish, dispatchMarkdown]) {
    for (const job of scenario.required) assertRequiredProducer(scenario, job);
  }
});
