/** ValidateChangedFiles for a develop candidate, before integration. */
const path = require('node:path');
const {
  canonicalArtifactPaths,
  readVerifiedManifest,
} = require('./planning-db/export-integrity.cjs');
const { checkFormattingAndLint } = require('./check-changed.cjs');
const {
  defaultRunGitLines,
  listCommittedChangedFiles,
  resolveIterationComparison,
} = require('./git-local-changes.cjs');
const { createGitRepositoryEnvironment } = require('./lib/git-repository-environment.cjs');

function checkCandidateTree(git, headRef, headSha) {
  const [candidate] = git(['rev-parse', '--verify', '--end-of-options', `${headRef}^{commit}`]);
  if (candidate !== headSha)
    throw new Error('Check out the candidate before validation. The checked-out HEAD differs.');
  if (git(['diff', '--name-only', '-z', headSha, '--']).length > 0) {
    throw new Error('The working tree differs from the candidate. Validate the committed files.');
  }
}

function checkWhitespace(git, baseSha, headSha) {
  try {
    git(['diff', '--check', baseSha, headSha, '--']);
  } catch (error) {
    throw new Error(error.stdout?.trim() || 'Unable to verify the candidate diff.', {
      cause: error,
    });
  }
}

function checkProjectionDiff(git, base, head, root) {
  const edits = git([
    'diff',
    '--name-only',
    '-z',
    '--no-renames',
    base,
    head,
    '--',
    ...canonicalArtifactPaths,
  ]);
  if (!edits.length) return;
  const tracked = git([
    'ls-tree',
    '-r',
    '--name-only',
    '-z',
    head,
    '--',
    ...canonicalArtifactPaths,
  ]);
  if (tracked.length !== canonicalArtifactPaths.length)
    throw new Error('Incomplete planning:db:export projection set.');
  // A fresh develop checkout has no compiled crypto package. Only projection edits need it.
  require('node:child_process').execFileSync(
    process.execPath,
    [
      require.resolve('typescript/bin/tsc'),
      '-p',
      path.join(root, 'packages/@dvt/crypto/tsconfig.json'),
    ],
    { stdio: 'inherit' }
  );
  readVerifiedManifest(root);
}

function comparisonBase(git, baseRef, headRef) {
  // The hosted candidate is a merge commit and must contain its exact base.
  if (baseRef !== 'refs/remotes/origin/develop' || headRef !== 'HEAD') return baseRef;
  const bases = git(['merge-base', '--all', baseRef, headRef]);
  if (bases.length !== 1) throw new Error('Develop readiness requires one common ancestor.');
  return bases[0];
}

function candidateFiles(baseRef, headRef, repoRootPath) {
  if (!baseRef || !headRef) throw new Error('Develop readiness requires both base and head.');
  const options = { repoRootPath, env: createGitRepositoryEnvironment() };
  const git = (args) => defaultRunGitLines(args, options);
  const { baseSha, headSha } = resolveIterationComparison({
    baseRef: comparisonBase(git, baseRef, headRef),
    repoRootPath,
  });
  checkCandidateTree(git, headRef, headSha);
  checkWhitespace(git, baseSha, headSha);
  checkProjectionDiff(git, baseSha, headSha, repoRootPath);
  return listCommittedChangedFiles({ baseRef: baseSha, headRef: headSha, runGitLines: git });
}

async function main([baseRef, headRef]) {
  const changed = candidateFiles(baseRef, headRef, path.resolve(__dirname, '..'));
  const status = await checkFormattingAndLint(changed);
  if (status === 0) console.log('Develop readiness passed.');
  return status;
}

if (require.main === module) {
  main(process.argv.slice(2)).then(
    (status) => {
      process.exitCode = status;
    },
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    }
  );
}

module.exports = { candidateFiles };
