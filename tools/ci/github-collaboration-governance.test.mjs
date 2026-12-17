import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

import yaml from 'js-yaml';

function readText(path) {
  return readFileSync(path, 'utf8');
}

test('GitHub collaboration governance keeps ownership, dependency, and PR policy surfaces wired', () => {
  const codeowners = readText('.github/CODEOWNERS');
  const dependabotSource = readText('.github/dependabot.yml');
  const dependabot = yaml.load(dependabotSource);
  const pullRequestTemplate = readText('.github/pull_request_template.md');
  const prInstructions = readText('AGENTS.md');
  const prQualityGate = readText('.github/workflows/pr-quality-gate.yml');

  for (const requiredPattern of [
    '* @dunay2',
    '/packages/@dvt/engine/src/ @dunay2',
    '/packages/@dvt/adapter-temporal/ @dunay2',
    '/packages/@dvt/adapter-postgres/ @dunay2',
    '/.github/workflows/ @dunay2',
    '/.github/CODEOWNERS @dunay2',
  ]) {
    assert.match(codeowners, new RegExp(escapeRegExp(requiredPattern)));
  }

  assert.match(dependabotSource, /package-ecosystem:\s*'github-actions'/u);
  assert.match(dependabotSource, /directory:\s*'\/'/u);

  const npmUpdates = dependabot.updates.find((update) => update['package-ecosystem'] === 'npm');
  const actionUpdates = dependabot.updates.find(
    (update) => update['package-ecosystem'] === 'github-actions'
  );
  assert.deepEqual(npmUpdates['commit-message'], {
    prefix: 'chore',
    include: 'scope',
  });
  assert.deepEqual(actionUpdates['commit-message'], {
    prefix: 'chore(ci)',
  });
  assert.deepEqual(actionUpdates.groups.codeql.patterns, ['github/codeql-action/*']);

  assert.match(pullRequestTemplate, /Declared ARC Level/u);
  assert.match(pullRequestTemplate, /docs\/evidence\/ED-YYYYMMDD-<slug>\.md/u);

  assert.ok(
    pullRequestTemplate.trim().length >= 50,
    'active PR template must satisfy CI body length policy'
  );
  assert.match(
    readText('docs/planning/status/governance-document-rule-inventory.md'),
    /CODEOWNERS/u
  );
  assert.match(prInstructions, /pnpm pr:validate-title/u);
  assert.match(prInstructions, /gh pr create/u);
  assert.match(prInstructions, /--body/u);

  for (const [body, status] of [
    ['x'.repeat(49), 1],
    ['x'.repeat(50), 0],
    [' '.repeat(50), 1],
  ]) {
    const result = spawnSync(process.execPath, ['tools/ci/check-pr-description.mjs'], {
      env: { ...process.env, PR_BODY: body },
      encoding: 'utf8',
    });
    assert.equal(result.status, status, result.stdout + result.stderr);
  }

  assert.match(prQualityGate, /run: node scripts\/validate-pr-title\.cjs "\$PR_TITLE"/u);
  assert.match(prQualityGate, /PR_TITLE: \$\{\{ github\.event\.pull_request\.title \}\}/u);
  assert.doesNotMatch(prQualityGate, /amannn\/action-semantic-pull-request/u);
});

test('PR metadata rejects invalid submissions immediately after checkout and before dependency setup', () => {
  const workflow = yaml.load(readText('.github/workflows/pr-quality-gate.yml'));
  const steps = workflow.jobs['pr-checks'].steps;
  assert.deepEqual(
    steps.slice(0, 4).map((step) => step.name),
    [
      'Checkout',
      'Check PR title follows Conventional Commits',
      'Check PR size',
      'Check if description is present',
    ]
  );
  for (const step of steps.slice(1, 4)) {
    assert.equal(step.if, "github.event_name == 'pull_request'");
  }
  assert.equal(steps[1].run, 'node scripts/validate-pr-title.cjs "$PR_TITLE"');
  assert.equal(steps[2].run, 'node tools/ci/check-pr-size.mjs');
  assert.equal(steps[3].run, 'node tools/ci/check-pr-description.mjs');
  assert.ok(steps.findIndex((step) => step.uses === './.github/actions/setup-node-pnpm') > 3);
});

test('trusted PR metadata mutation is isolated from candidate-code validation', () => {
  const prQualitySource = readText('.github/workflows/pr-quality-gate.yml');
  const labelerSource = readText('.github/workflows/pr-labeler.yml');
  const prQuality = yaml.load(prQualitySource);
  const labeler = yaml.load(labelerSource);

  assert.deepEqual(labeler.on, {
    workflow_run: { workflows: ['PR Quality Gate'], types: ['completed'] },
  });
  assert.deepEqual(labeler.permissions, {
    contents: 'read',
    'pull-requests': 'write',
  });
  assert.deepEqual(Object.keys(labeler.jobs), ['label_pull_request']);

  const job = labeler.jobs.label_pull_request;
  assert.equal(job.if, "github.event.workflow_run.event == 'pull_request'");
  const [resolve, apply] = job.steps;
  assert.deepEqual(
    job.steps.map((step) => step.uses),
    [
      'actions/github-script@3a2844b7e9c422d3c10d287c895573f7108da1b3',
      'actions/labeler@b8dd2d9be0f68b860e7dae5dae7d772984eacd6d',
    ]
  );
  assert.equal(resolve.id, 'current_pr');
  assert.equal(apply.if, "steps.current_pr.outputs.number != ''");
  assert.equal(apply.with['pr-number'], '${{ steps.current_pr.outputs.number }}');
  assert.equal(apply.with['configuration-path'], '.github/labeler.yml');
  assert.equal(
    job.steps.some((step) => step.run),
    false
  );
  assert.equal(Object.hasOwn(yaml.load(readText('.github/labeler.yml')), 'pr-size-exempt'), false);
  assert.equal(prQuality.permissions['pull-requests'], 'read');
  assert.doesNotMatch(prQualitySource, /actions\/labeler@/u);

  const checkout = prQuality.jobs['pr-checks'].steps.find((step) =>
    String(step.uses ?? '').startsWith('actions/checkout@')
  );
  assert.equal(checkout.with['persist-credentials'], false);

  const stepNames = prQuality.jobs['pr-checks'].steps.map((step) => step.name);
  assert.equal(stepNames.includes('Checkout reviewed-commit evidence history'), false);
  assert.equal(stepNames.includes('Validate DBT round-trip capability truth'), false);
  assert.equal(stepNames.includes('Remove reviewed-commit evidence checkout'), false);
  assert.doesNotMatch(prQualitySource, /DVT_GIT_EVIDENCE_REPO/u);

  assert.doesNotMatch(prQualitySource, /uses: \.\/\.github\/actions\/fetch-scope-base/u);
  assert.match(prQualitySource, /GIT_BASE:\s*\$\{\{ github\.event\.pull_request\.base\.sha \}\}/u);
});

test('the labeler resolves only the current pull request to main', async (t) => {
  const workflow = yaml.load(readText('.github/workflows/pr-labeler.yml'));
  const [resolve] = workflow.jobs.label_pull_request.steps;
  const listPulls = Symbol('list open pull requests');
  const current = {
    number: 42,
    head: { repo: { id: 2 }, sha: 'b'.repeat(40) },
    base: { repo: { id: 1 }, ref: 'main' },
  };
  const stale = { ...current, head: { ...current.head, sha: 'a'.repeat(40) } };
  const wrongBase = { ...current, base: { ...current.base, ref: 'develop' } };
  const otherFork = { ...current, head: { ...current.head, repo: { id: 3 } } };

  for (const [name, pulls, numbers] of [
    ['current fork and head', [stale, current], [42]],
    ['stale workflow', [stale], []],
    ['other destination', [wrongBase], []],
    ['other fork', [otherFork], []],
    ['ambiguous results', [current, current], []],
  ]) {
    await t.test(name, async () => {
      const outputs = [];
      await runInNewContext(`(async () => { ${resolve.with.script} })()`, {
        context: {
          repo: { owner: 'dunay2', repo: 'dvt' },
          payload: {
            repository: { id: 1, default_branch: 'main' },
            workflow_run: {
              head_repository: { id: 2, owner: { login: 'contributor' } },
              head_branch: 'fix/labeler-proof',
              head_sha: current.head.sha,
            },
          },
        },
        github: {
          rest: { pulls: { list: listPulls } },
          paginate: async (method, query) => {
            assert.equal(method, listPulls);
            assert.equal(query.owner, 'dunay2');
            assert.equal(query.repo, 'dvt');
            assert.equal(query.head, 'contributor:fix/labeler-proof');
            assert.equal(query.base, 'main');
            assert.equal(query.state, 'open');
            return pulls;
          },
        },
        core: {
          setOutput: (name, number) => {
            assert.equal(name, 'number');
            outputs.push(number);
          },
        },
      });
      assert.deepEqual(outputs, numbers);
    });
  }
});
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}
