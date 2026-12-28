/**
 * Owned concern: exact validation-input identities and persisted pre-push receipts.
 * @baseline ADR-0053: reusable evidence retains complete input and validation-level identity.
 * @decision Preserve Git fingerprints and receipt matching independently of CLI execution.
 * @consequence Callers must await successful validation; partial iteration cannot write acceptance.
 * @version 1.0.0
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { isDeepStrictEqual } = require('node:util');
const { createSha256Hasher, sha256HexUtf8, utf8Bytes } = require('@dvt/crypto');
const repoRoot = path.resolve(__dirname, '../..');
const STAMP_VERSION = 2;
const STAMP_PURPOSE = 'local-push-readiness';

function runGitText(args, options = {}) {
  return execFileSync('git', args, {
    cwd: options.repoRootPath || repoRoot,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function safeRunGitText(args, options = {}) {
  try {
    if (typeof options.runGitText === 'function') {
      return options.runGitText(args, options);
    }
    return runGitText(args, options);
  } catch {
    return '';
  }
}

function resolvePrepushStampPath(options = {}) {
  const output = safeRunGitText(['rev-parse', '--git-path', 'dvt-prepush-ok.json'], options)
    .trim()
    .replace(/\\/g, '/');

  return path.resolve(options.repoRootPath || repoRoot, output || '.git/dvt-prepush-ok.json');
}

function untrackedFileFingerprint(changedFiles, options = {}) {
  const root = options.repoRootPath || repoRoot;
  const hash = createSha256Hasher();
  const git = options.runGitText || runGitText;
  const untracked = git(['ls-files', '--others', '--exclude-standard'], options)
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\\/g, '/'))
    .filter(Boolean)
    .filter((filePath) => changedFiles.includes(filePath))
    .sort();

  for (const filePath of untracked) {
    hash.update(utf8Bytes(`path:${filePath}\0`));
    const absolutePath = path.resolve(root, filePath);
    hash.update(fs.readFileSync(absolutePath));
    hash.update(utf8Bytes('\0'));
  }

  return hash.digestHex();
}

function computePrepushStateFingerprint(changedFiles, options = {}) {
  const hash = createSha256Hasher();
  hash.update(
    utf8Bytes(
      options.validationFingerprint || computePrepushValidationFingerprint(changedFiles, options)
    )
  );
  // A first push legitimately has no upstream; required validation evidence is never optional.
  const upstream = safeRunGitText(['rev-parse', '--verify', '@{u}^{commit}'], options).trim();
  hash.update(utf8Bytes(`\nupstream:${upstream}\n`));
  if (upstream) {
    const git = options.runGitText || runGitText;
    hash.update(
      utf8Bytes(git(['diff', '--binary', '--diff-filter=ACMRD', `${upstream}...HEAD`], options))
    );
  }
  return hash.digestHex();
}

function computePrepushValidationFingerprint(changedFiles, options = {}) {
  const hash = createSha256Hasher();
  const baseRef = process.env.GIT_BASE || 'origin/main';
  const git = options.runGitText || runGitText;
  const [head, base, comparisonHead] = ['HEAD', baseRef, process.env.GIT_HEAD || 'HEAD'].map(
    (ref) => git(['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`], options).trim()
  );
  const parts = [
    ['diff', '--binary', '--diff-filter=ACMRD', `${base}...${head}`],
    ['diff', '--cached', '--binary', '--diff-filter=ACMRD'],
    ['diff', '--binary', '--diff-filter=ACMRD'],
  ];

  hash.update(
    utf8Bytes(
      JSON.stringify({
        changedFiles,
        head,
        base,
        comparisonHead,
        snapshot: Boolean(process.env.GIT_HEAD),
        releaseCheckpoint: process.env.DVT_RELEASE_CHECKPOINT ?? null,
        releaseContinuation: process.env.DVT_RELEASE_CONTINUATION ?? null,
      })
    )
  );
  for (const args of parts) {
    hash.update(utf8Bytes(`\n$ git ${args.join(' ')}\n`));
    hash.update(utf8Bytes(git(args, options)));
  }
  hash.update(utf8Bytes('\nuntracked\n'));
  hash.update(utf8Bytes(untrackedFileFingerprint(changedFiles, options)));

  return hash.digestHex();
}

function validationLevel(options = {}) {
  return options.full ? 'full' : 'default';
}

function validationLevelSatisfies(actual, required) {
  return actual === 'full' || actual === required;
}

function buildPrepushStamp(changedFiles, options = {}) {
  const validationFingerprint =
    options.validationFingerprint || computePrepushValidationFingerprint(changedFiles, options);
  return {
    version: STAMP_VERSION,
    purpose: STAMP_PURPOSE,
    platform: options.platform ?? process.platform,
    validationLevel: validationLevel(options),
    changedFiles: [...changedFiles],
    stateFingerprint:
      options.stateFingerprint ||
      computePrepushStateFingerprint(changedFiles, {
        ...options,
        validationFingerprint,
      }),
    validationFingerprint,
  };
}

function isPrepushStampValid(stamp, expected) {
  if (!stamp) return false;
  if (!isDeepStrictEqual([stamp.version, stamp.purpose], [STAMP_VERSION, STAMP_PURPOSE]))
    return false;
  if (stamp.platform !== expected.platform) return false;
  if (!validationLevelSatisfies(stamp.validationLevel, expected.validationLevel)) return false;
  if (!isDeepStrictEqual(stamp.changedFiles, expected.changedFiles)) return false;
  if (stamp.stateFingerprint === expected.stateFingerprint) return true;
  return (
    Boolean(stamp.validationFingerprint) &&
    stamp.validationFingerprint === expected.validationFingerprint
  );
}

function readPrepushStamp(options = {}) {
  try {
    return JSON.parse(fs.readFileSync(resolvePrepushStampPath(options), 'utf8'));
  } catch {
    return null;
  }
}

function writePrepushStamp(stamp, options = {}) {
  const stampPath = resolvePrepushStampPath(options);
  fs.mkdirSync(path.dirname(stampPath), { recursive: true });
  fs.writeFileSync(stampPath, `${JSON.stringify(stamp, null, 2)}\n`);
}

// Progress is a completed prefix of one local Web plan, never an acceptance stamp.
function webProgressIdentity(options) {
  const { env, plan } = options;
  const git = (args) => runGitText(args, options).trim();
  if (git(['status', '--porcelain', '--untracked-files=all'])) return null;
  const head = git(['rev-parse', '--verify', 'HEAD']);
  const base = git(['rev-parse', '--verify', 'refs/remotes/origin/main']);
  const settings = Object.entries(env)
    .filter(([key]) =>
      /^(?:DVT_|CYPRESS_|NODE_|VITE_|PG|PATH$|TZ$|GIT_BASE$|GIT_HEAD$|DATABASE_URL$)/iu.test(key)
    )
    .filter(([key]) => key !== 'DVT_VALIDATION_DEADLINE_MS')
    .sort(([a], [b]) => a.localeCompare(b));
  const tools = [
    process.execPath,
    env.DVT_DBT_BIN,
    env.DVT_TEMPORAL_TEST_SERVER_PATH,
    env.CYPRESS_RUN_BINARY,
    env.CHROME_BIN,
  ]
    .filter(Boolean)
    .map(webToolIdentity);
  if (tools.includes(null)) return null;
  return sha256HexUtf8(
    JSON.stringify([
      head,
      base,
      process.platform,
      process.arch,
      process.version,
      settings,
      tools,
      plan,
    ])
  );
}

function webToolIdentity(file) {
  // Bare executable names belong to the child process's PATH resolution.
  if (!path.isAbsolute(file)) return null;
  try {
    const info = fs.statSync(file);
    return info.isFile() ? [file, info.size, info.mtimeMs] : null;
  } catch {
    return null;
  }
}

function readWebProgress(file, identity, plan) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data.version !== 1 || data.identity !== identity) return null;
    if (!Number.isSafeInteger(data.started)) return null;
    const age = Date.now() - data.started;
    if (age < 0 || age > 24 * 60 * 60 * 1000) return null;
    if (!Array.isArray(data.completed)) return null;
    const prefix = plan.slice(0, data.completed.length);
    return isDeepStrictEqual(data.completed, prefix) ? data : null;
  } catch {
    return null;
  }
}

function openWebValidationProgress(options) {
  const { env, repoRootPath } = options;
  const run = (_step, execute) => execute();
  if (env.DVT_WEB_VALIDATION_PROGRESS !== '1') return run;
  if ([env.CI, env.GITHUB_ACTIONS, env.DVT_CI].some(Boolean)) return run;
  const plan = options.plan.map(sha256HexUtf8);
  const identity = webProgressIdentity(options);
  if (!identity) return run;
  const relative = runGitText(['rev-parse', '--git-path', 'dvt-web-progress.json'], options).trim();
  const file = path.resolve(repoRootPath, relative);
  const state = readWebProgress(file, identity, plan) ?? {
    version: 1,
    identity,
    started: Date.now(),
    completed: [],
  };
  let index = 0;
  return (step, execute, label = step) => {
    const key = sha256HexUtf8(step);
    if (plan[index] !== key) throw new Error('Web validation plan changed during execution');
    index += 1;
    if (index <= state.completed.length) {
      console.log(`[web:test:changed] resumed ${label}`);
      return;
    }
    execute();
    state.completed.push(key);
    writeWebProgress(file, state);
  };
}

function writeWebProgress(file, state) {
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

module.exports = {
  buildPrepushStamp,
  isPrepushStampValid,
  openWebValidationProgress,
  readPrepushStamp,
  writePrepushStamp,
  validationLevelSatisfies,
};
