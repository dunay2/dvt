/** Enforce the effective publication policy of main, independently of develop synchronization. */
import { isDeepStrictEqual } from 'node:util';

export const REQUIRED_CHECK_CONTEXTS = Object.freeze([
  'All Checks Required for Merge',
  'Complete release candidate integrity check',
  'Code Quality Required for Merge',
  'Test Suite Required for Merge',
  'Contracts Required for Merge',
  'CodeQL analyze (javascript-typescript)',
  'Dependency Review',
]);
export const GITHUB_ACTIONS_APP_ID = 15368;

const repositoryRequirements = [
  ['allowRebaseMerge', false, 'Release pull-request policy still allows rebase merges.'],
  ['allowSquashMerge', true, 'Release pull-request policy does not allow squash merges.'],
  [
    'squashMergeCommitTitle',
    'PR_TITLE',
    'Squash commits must use the pull-request title as their title.',
  ],
  [
    'squashMergeCommitMessage',
    'BLANK',
    'Squash commit bodies must be blank to avoid replaying internal commit identities.',
  ],
];

function repositoryViolations(repository) {
  const violations = [];
  if (typeof repository.allowMergeCommit !== 'boolean') {
    violations.push('Repository merge commit availability must be visible.');
  }
  for (const [field, expected, message] of repositoryRequirements) {
    if (repository[field] !== expected) violations.push(message);
  }
  return violations;
}

function coversMain(repository, ruleset) {
  const { include, exclude } = ruleset.conditions?.refName ?? {};
  if (repository.defaultBranch !== 'main') return false;
  if (!Array.isArray(include) || !isDeepStrictEqual(exclude, [])) return false;
  return include.includes('~DEFAULT_BRANCH') || include.includes('refs/heads/main');
}

function checkViolations({ requiredStatusChecks = [] }) {
  const contexts = new Set(
    requiredStatusChecks
      .filter((check) => Number(check.integrationId) === GITHUB_ACTIONS_APP_ID)
      .map((check) => check.context)
  );
  return REQUIRED_CHECK_CONTEXTS.filter((context) => !contexts.has(context)).map(
    (context) => `The main ruleset must require the ${context} status check from GitHub Actions.`
  );
}

function branchViolations(repository, ruleset) {
  const violations = [];
  if (!isDeepStrictEqual(ruleset.allowedMergeMethods, ['squash'])) {
    violations.push('The main ruleset must expose squash as its sole allowed merge method.');
  }
  if (ruleset.target !== 'branch') {
    violations.push('The protected main ruleset must target branches.');
  }
  if (ruleset.enforcement !== 'active') {
    violations.push('The protected main ruleset must be active.');
  }
  if (!coversMain(repository, ruleset)) {
    violations.push('The protected branch ruleset must apply unequivocally to main.');
  }
  if (!isDeepStrictEqual(ruleset.bypassActors, [])) {
    violations.push('The protected main ruleset must explicitly exclude bypass actors.');
  }
  if (ruleset.strictRequiredStatusChecksPolicy !== true) {
    violations.push('Required status checks must require an up-to-date branch.');
  }
  return violations;
}

export function assessRepositoryMergePolicy(policy) {
  const { repository = {}, mainRuleset: ruleset = {} } = policy ?? {};
  return [
    ...repositoryViolations(repository),
    ...branchViolations(repository, ruleset),
    ...checkViolations(ruleset),
  ];
}

const REQUIRED_CHECKS = REQUIRED_CHECK_CONTEXTS.map((context) => ({
  context,
  integration_id: GITHUB_ACTIONS_APP_ID,
}));
export function buildReleaseMergePolicyUpdate(repository, ruleset) {
  if (repository.default_branch !== 'main') {
    throw new Error('Release policy configuration requires main as the default branch.');
  }
  const rules = structuredClone(
    ruleset.rules.map(({ type, parameters }) => ({ type, parameters }))
  );
  const pullRequestRule = rules.find((rule) => rule.type === 'pull_request');
  if (!pullRequestRule) {
    throw new Error(`Ruleset ${ruleset.name} does not contain a pull_request rule.`);
  }
  pullRequestRule.parameters.allowed_merge_methods = ['squash'];

  let requiredChecksRule = rules.find((rule) => rule.type === 'required_status_checks');
  if (!requiredChecksRule) {
    requiredChecksRule = {
      type: 'required_status_checks',
      parameters: {
        do_not_enforce_on_create: true,
        strict_required_status_checks_policy: true,
        required_status_checks: [],
      },
    };
    rules.push(requiredChecksRule);
  }
  const { required_status_checks: checks = [] } = requiredChecksRule.parameters;
  requiredChecksRule.parameters.required_status_checks = [
    ...checks.filter((check) => !REQUIRED_CHECK_CONTEXTS.includes(check.context)),
    ...REQUIRED_CHECKS,
  ];
  requiredChecksRule.parameters.strict_required_status_checks_policy = true;
  requiredChecksRule.parameters.do_not_enforce_on_create = true;

  return {
    repository: {
      allow_rebase_merge: false,
      allow_squash_merge: true,
      squash_merge_commit_title: 'PR_TITLE',
      squash_merge_commit_message: 'BLANK',
    },
    ruleset: {
      name: ruleset.name,
      target: 'branch',
      enforcement: 'active',
      bypass_actors: [],
      conditions: {
        ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] },
      },
      rules,
    },
  };
}
