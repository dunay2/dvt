const test = require('node:test');
const assert = require('node:assert/strict');
const {
  prepareReleaseStage,
  readReleaseStage,
  selectStageResponsibilities,
} = require('./feature-mechanization-release-stage.cjs');

const checkpoint = '1'.repeat(40);
const continuation = '2'.repeat(40);
const binding = { path: 'src/port.ts', symbol: 'execute' };
const baseSha = 'a'.repeat(40);
const headSha = 'b'.repeat(40);

function stageReader({ dirty = false, foreign = false } = {}) {
  const commits = new Map([
    ['refs/remotes/origin/main^{commit}', baseSha],
    ['refs/remotes/origin/develop^{commit}', foreign ? headSha : continuation],
    ['HEAD^{commit}', headSha],
  ]);
  return {
    resolveComparison: () => ({ baseSha, headSha }),
    runGit(args) {
      if (args[0] === 'rev-parse') return commits.get(args.at(-1));
      if (args[0] === 'status') return dirty ? ' M src/port.ts' : '';
      if (args[0] === 'merge-base' && args[2] === continuation && foreign)
        throw new Error('Continuation is outside develop.');
      if (args[0] === 'merge-base') return '';
      throw new Error('Unexpected Git command.');
    },
  };
}

function inventory(content) {
  const files = content === undefined ? [] : [binding.path];
  return {
    readCurrentFiles: () => files,
    readSource: () => content,
  };
}

test('requires a pair of immutable commit identifiers', () => {
  assert.equal(readReleaseStage({}), null);
  assert.deepEqual(
    readReleaseStage({
      DVT_RELEASE_CHECKPOINT: checkpoint,
      DVT_RELEASE_CONTINUATION: continuation,
    }),
    { checkpoint, continuation }
  );
  assert.throws(() => readReleaseStage({ DVT_RELEASE_CHECKPOINT: checkpoint }), /full commit/);
  assert.throws(
    () =>
      readReleaseStage({
        DVT_RELEASE_CHECKPOINT: 'develop',
        DVT_RELEASE_CONTINUATION: continuation,
      }),
    /full commit/
  );
});

test('binds a stage to clean HEAD, published main and the shared continuation', () => {
  const input = { checkpoint, continuation };
  assert.deepEqual(prepareReleaseStage(stageReader(), input).identity, {
    base: baseSha,
    candidate: headSha,
    ...input,
  });
  assert.throws(() => prepareReleaseStage(stageReader({ dirty: true }), input), /clean checkout/);
  assert.throws(() => prepareReleaseStage(stageReader({ foreign: true }), input), /in the history/);
  assert.throws(
    () => prepareReleaseStage(stageReader(), { checkpoint: continuation, continuation }),
    /intermediate historical checkpoint/
  );
});

test('retains a published responsibility even when its source is missing from the stage', () => {
  const base = inventory('export function execute() { return 1; }');
  const selection = selectStageResponsibilities(base, inventory());
  assert.equal(selection.includes(binding), true);
  assert.deepEqual(selection.deferred, []);
});

test('retains a newly implemented responsibility and its declared tests', () => {
  const candidate = inventory('export function execute() { return 1; }');
  const selection = selectStageResponsibilities(inventory(), candidate);
  const checked = { ...binding, testPaths: ['src/port.test.ts'] };
  assert.equal(selection.includes(checked), true);
  assert.deepEqual(selection.deferred, []);
});

test('defers only a symbol that is absent from both trees', () => {
  const existing = inventory('export function other() { return 1; }');
  const selection = selectStageResponsibilities(existing, existing);
  assert.equal(selection.includes(binding), false);
  assert.deepEqual(selection.deferred, [binding]);
});
