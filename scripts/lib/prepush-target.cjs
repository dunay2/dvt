/** Select local readiness using the pushed ref and the pull request's actual base. */
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');

const bases = ['main', 'develop'];
const commandOptions = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] };

function checkedBase(value) {
  if (!bases.includes(value)) throw new Error('Expected --base main or develop.');
  return value;
}

function readGit(args) {
  try {
    return execFileSync('git', args, commandOptions).trim();
  } catch (error) {
    if (args[0] === 'config' && error.status === 1) return '';
    throw error;
  }
}

function openPrBases(branch) {
  const output = execFileSync(
    'gh',
    [
      'api',
      '--method',
      'GET',
      'repos/{owner}/{repo}/pulls',
      '-F',
      'head={owner}:' + branch,
      '-f',
      'state=open',
      '--jq',
      '.[].base.ref',
    ],
    commandOptions
  ).trim();
  return output.split(/\r?\n/u).filter(Boolean).map(checkedBase);
}

function strongestBase(targets) {
  return targets.includes('main') ? 'main' : targets[0];
}

function preferredBase(branch, git) {
  const preference = git(['config', '--get', 'branch.' + branch + '.gh-merge-base']);
  if (preference) return checkedBase(preference);
  throw new Error(
    'No PR target for ' +
      branch +
      '. Set git config branch.' +
      branch +
      '.gh-merge-base develop (or main), or pass --base to manual preflight.'
  );
}

function pushedDestination(row, head, git) {
  const [localRef, objectId, remoteRef, remoteId] = row.split(/\s+/u);
  if (!remoteId || !remoteRef.startsWith('refs/')) throw new Error('Invalid Git pre-push update.');
  if (localRef === '(delete)') return undefined;
  const candidate = git(['rev-parse', '--verify', '--end-of-options', objectId + '^{commit}']);
  if (candidate !== head) throw new Error('Run pre-push from the checked-out commit being pushed.');
  return remoteRef.startsWith('refs/heads/') ? remoteRef.slice('refs/heads/'.length) : 'main';
}

function pushedBranches(updates, git) {
  const head = git(['rev-parse', '--verify', 'HEAD^{commit}']);
  const rows = updates.trim().split(/\r?\n/u).filter(Boolean);
  return new Set(rows.map((row) => pushedDestination(row, head, git)).filter(Boolean));
}

function destinationBase(branch, { explicit, hook, current, git, pullRequests }) {
  if (branch === 'main') return 'main';
  if (branch === 'develop') return hook ? 'develop' : (explicit ?? 'develop');
  if (branch) return strongestBase(pullRequests(branch)) ?? explicit ?? preferredBase(current, git);
  if (explicit) return explicit;
  throw new Error('Detached HEAD requires --base main or develop.');
}

function explicitBase(argv) {
  const index = argv.indexOf('--base');
  return index < 0 ? undefined : checkedBase(argv[index + 1]);
}

function resolvePrepushTarget(
  argv,
  { git = readGit, pullRequests = openPrBases, pushUpdates = () => readFileSync(0, 'utf8') } = {}
) {
  const explicit = explicitBase(argv);
  const hook = argv.includes('--hook');
  const current = git(['branch', '--show-current']);
  const destinations = hook ? pushedBranches(pushUpdates(), git) : [current];
  const target = strongestBase(
    Array.from(destinations, (branch) =>
      destinationBase(branch, { explicit, hook, current, git, pullRequests })
    )
  );
  if (!target) return undefined;
  if ((explicit ?? target) === target) return target;
  throw new Error('The confirmed target is ' + target + '. Use that base for validation.');
}

module.exports = { resolvePrepushTarget };
