/**
 * Owned concern: bind staged release evidence to reviewed Git trees.
 * The ordinary implementation gate remains responsible for complete coverage.
 */
const { FeatureMechanizationGitDiffReader } = require('./feature-mechanization-git-diff.cjs');
const { extractQualifiedSourceSymbols } = require('./component-source-responsibilities.cjs');

const commitSha = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;

function readReleaseStage(env = process.env) {
  const checkpoint = env.DVT_RELEASE_CHECKPOINT;
  const continuation = env.DVT_RELEASE_CONTINUATION;
  if (checkpoint === undefined && continuation === undefined) return null;
  if (!commitSha.test(checkpoint ?? '') || !commitSha.test(continuation ?? ''))
    throw new Error('Staged release evidence requires both full commit SHAs.');
  return { checkpoint, continuation };
}

function snapshot(reader, baseRef, headRef) {
  return new FeatureMechanizationGitDiffReader({
    repoRootPath: reader.repoRootPath,
    baseRef,
    headRef,
    includeWorktree: false,
  });
}

function resolveCommit(reader, ref) {
  return reader.runGit(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']).trim();
}

function requireAncestor(reader, ancestor, descendant) {
  try {
    reader.runGit(['merge-base', '--is-ancestor', ancestor, descendant]);
  } catch (error) {
    throw new Error(`Staged release requires ${ancestor} in the history of ${descendant}.`, {
      cause: error,
    });
  }
}

function prepareReleaseStage(reader, input) {
  const { baseSha, headSha } = reader.resolveComparison();
  const main = resolveCommit(reader, 'refs/remotes/origin/main');
  const develop = resolveCommit(reader, 'refs/remotes/origin/develop');
  const head = resolveCommit(reader, 'HEAD');
  if (baseSha !== main || headSha !== head)
    throw new Error(
      'Staged release evidence requires the observed main base and the current HEAD.'
    );
  if (reader.runGit(['status', '--porcelain=v1', '--untracked-files=normal']).trim())
    throw new Error('Staged release evidence requires a clean checkout.');
  if (input.checkpoint === input.continuation || input.checkpoint === baseSha)
    throw new Error('Staged release requires an intermediate historical checkpoint.');
  requireAncestor(reader, baseSha, headSha);
  requireAncestor(reader, baseSha, input.checkpoint);
  requireAncestor(reader, input.checkpoint, input.continuation);
  requireAncestor(reader, input.continuation, develop);
  return {
    base: snapshot(reader, baseSha, baseSha),
    candidate: snapshot(reader, baseSha, headSha),
    checkpoint: snapshot(reader, baseSha, input.checkpoint),
    continuation: snapshot(reader, baseSha, input.continuation),
    identity: { base: baseSha, candidate: headSha, ...input },
  };
}

function symbolInventory(reader) {
  const paths = new Set(reader.readCurrentFiles());
  const cached = new Map();
  return ({ path, symbol }) => {
    if (!paths.has(path)) return false;
    if (!cached.has(path)) {
      const content = reader.readSource(path);
      cached.set(path, new Set(extractQualifiedSourceSymbols({ path, content })));
    }
    return cached.get(path).has(symbol);
  };
}

function selectStageResponsibilities(base, candidate) {
  const published = symbolInventory(base);
  const delivered = symbolInventory(candidate);
  const deferred = [];
  return {
    deferred,
    includes(binding) {
      if (published(binding) || delivered(binding)) return true;
      deferred.push(binding);
      return false;
    },
  };
}

module.exports = {
  prepareReleaseStage,
  readReleaseStage,
  selectStageResponsibilities,
};
