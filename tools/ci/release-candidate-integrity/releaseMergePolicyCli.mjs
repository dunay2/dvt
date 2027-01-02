import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import {
  assessRepositoryMergePolicy,
  buildReleaseMergePolicyUpdate,
} from './releaseMergePolicy.mjs';

export { buildReleaseMergePolicyUpdate } from './releaseMergePolicy.mjs';

const SUPPORTED_FLAGS = new Set(['repo', 'ruleset']);

export function projectReleaseMergePolicy(repository, ruleset) {
  if (!Object.hasOwn(ruleset, 'bypass_actors') || !Array.isArray(ruleset.bypass_actors)) {
    throw new Error(
      'Repository ruleset does not expose bypass actors; release policy visibility is incomplete.'
    );
  }
  const entries = (ruleset.rules ?? []).map(({ type, parameters }) => [type, parameters]);
  const rules = new Map(entries);
  if (rules.size !== entries.length) {
    throw new Error('Repository ruleset contains conflicting rule definitions.');
  }
  const pullRequest = rules.get('pull_request') ?? {};
  const requiredChecks = rules.get('required_status_checks') ?? {};
  return {
    repository: {
      defaultBranch: repository.default_branch,
      allowMergeCommit: repository.allow_merge_commit,
      allowRebaseMerge: repository.allow_rebase_merge,
      allowSquashMerge: repository.allow_squash_merge,
      squashMergeCommitTitle: repository.squash_merge_commit_title,
      squashMergeCommitMessage: repository.squash_merge_commit_message,
    },
    mainRuleset: {
      target: ruleset.target,
      enforcement: ruleset.enforcement,
      bypassActors: structuredClone(ruleset.bypass_actors),
      conditions: {
        refName: structuredClone(ruleset.conditions?.ref_name),
      },
      allowedMergeMethods: pullRequest.allowed_merge_methods,
      strictRequiredStatusChecksPolicy:
        requiredChecks.strict_required_status_checks_policy === true,
      requiredStatusChecks: (requiredChecks.required_status_checks ?? []).map((check) => ({
        context: check.context,
        integrationId: check.integration_id,
      })),
    },
  };
}

function readOption(values, flag, value) {
  if (!flag.startsWith('--') || !value) {
    throw new TypeError(`Invalid release merge policy argument near ${flag}.`);
  }
  const name = flag.slice(2);
  if (!SUPPORTED_FLAGS.has(name)) {
    throw new TypeError(`Unknown release merge policy argument: ${flag}.`);
  }
  if (values.has(name)) {
    throw new TypeError(`Duplicate release merge policy argument: ${flag}.`);
  }
  values.set(name, value);
}

export function parseReleaseMergePolicyArguments(argv) {
  const [command, ...rest] = argv;
  if (!['inspect', 'configure'].includes(command)) {
    throw new TypeError('Release merge policy command must be inspect or configure.');
  }
  const values = new Map();
  for (let index = 0; index < rest.length; index += 2) {
    readOption(values, rest[index], rest[index + 1]);
  }
  const repository = values.get('repo');
  const rulesetName = values.get('ruleset');
  if (!repository || !rulesetName) {
    throw new TypeError('Release merge policy requires --repo and --ruleset.');
  }
  return { command, repository, rulesetName };
}

function defaultRequest({ method, path, body }) {
  const args = ['api', '--method', method, path];
  if (body) {
    args.push('--input', '-');
  }
  const output = execFileSync('gh', args, {
    encoding: 'utf8',
    input: body ? JSON.stringify(body) : undefined,
  });
  return output.trim() ? JSON.parse(output) : null;
}

function loadPolicy(repository, rulesetName, request) {
  const repositoryRecord = request({ method: 'GET', path: `repos/${repository}` });
  const rulesets = request({ method: 'GET', path: `repos/${repository}/rulesets` });
  const rulesetSummary = rulesets.find((candidate) => candidate.name === rulesetName);
  if (!rulesetSummary) {
    throw new Error(`Repository ruleset not found: ${rulesetName}.`);
  }
  const ruleset = request({
    method: 'GET',
    path: `repos/${repository}/rulesets/${rulesetSummary.id}`,
  });
  return { repositoryRecord, ruleset };
}

export function runReleaseMergePolicyCli(
  argv = process.argv.slice(2),
  { request = defaultRequest, write = (value) => console.log(value) } = {}
) {
  const { command, repository, rulesetName } = parseReleaseMergePolicyArguments(argv);
  let loaded = loadPolicy(repository, rulesetName, request);
  let policy = projectReleaseMergePolicy(loaded.repositoryRecord, loaded.ruleset);
  if (command === 'configure') {
    const update = buildReleaseMergePolicyUpdate(loaded.repositoryRecord, loaded.ruleset);
    const confirmed = loadPolicy(repository, rulesetName, request);
    if (!isDeepStrictEqual(confirmed, loaded)) {
      throw new Error('Repository release policy changed concurrently before configuration.');
    }
    request({ method: 'PATCH', path: `repos/${repository}`, body: update.repository });
    const rulesetBeforeWrite = request({
      method: 'GET',
      path: `repos/${repository}/rulesets/${loaded.ruleset.id}`,
    });
    if (!isDeepStrictEqual(rulesetBeforeWrite, loaded.ruleset)) {
      throw new Error('Repository ruleset changed concurrently before configuration.');
    }
    request({
      method: 'PUT',
      path: `repos/${repository}/rulesets/${loaded.ruleset.id}`,
      body: update.ruleset,
    });
    loaded = loadPolicy(repository, rulesetName, request);
    policy = projectReleaseMergePolicy(loaded.repositoryRecord, loaded.ruleset);
  }

  const violations = assessRepositoryMergePolicy(policy);
  write(JSON.stringify({ valid: violations.length === 0, violations, policy }, null, 2));
  return violations.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = runReleaseMergePolicyCli();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
