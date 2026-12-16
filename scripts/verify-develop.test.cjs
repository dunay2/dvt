/** Prove daily readiness against checked-out commits, including unusual Git paths. */
const assert = require('node:assert/strict');
const test = require('node:test');
const { repository } = require('./lib/feature-mechanization-git-fixture.cjs');
const { candidateFiles } = require('./verify-develop.cjs');

test('reads the exact committed paths without admitting unrelated untracked files', (t) => {
  const { root, base, write, commit } = repository(t);
  const file = 'columna de año.ts';
  write(file, 'export const value = 2;\n');
  const head = commit(base);
  write('scratch.ts', '// uncommitted\n');
  assert.deepEqual(candidateFiles(base, head, root), [file]);
});

test('rejects whitespace before running format or lint', (t) => {
  const { root, base, write, commit } = repository(t);
  write('model.ts', 'export const model = 2;  \n');
  const head = commit(base);
  assert.throws(() => candidateFiles(base, head, root), /model\.ts:1/u);
});

test('local develop readiness checks only the branch when develop advanced independently', (t) => {
  const { root, git, base, write, commit } = repository(t);
  const target = 'refs/remotes/origin/develop';
  write('upstream.ts', 'export const upstream = 1;\n');
  const upstream = commit(base);
  git('update-ref', target, upstream);
  git('switch', '--detach', base);
  write('local.ts', 'export const local = 1;\n');
  const head = commit(base);
  assert.deepEqual(candidateFiles(target, 'HEAD', root), ['local.ts']);
  assert.throws(() => candidateFiles(upstream, head, root), /ancestor/iu);
  write('local.ts', 'export const local = 2;  \n');
  commit(head);
  assert.throws(() => candidateFiles(target, 'HEAD', root), /local\.ts:1/u);
});

test('local develop readiness rejects unrelated histories', (t) => {
  const { root, git, base, write, commit } = repository(t);
  const target = 'refs/remotes/origin/develop';
  git('update-ref', target, base);
  git('switch', '--detach', base);
  write('unrelated.ts', 'export const unrelated = 1;\n');
  commit();
  assert.throws(() => candidateFiles(target, 'HEAD', root), /ancestor|merge-base/iu);
});

test('local develop readiness fails closed when there are two best common ancestors', (t) => {
  const { root, git, write, commit, base } = repository(t);
  const target = 'refs/remotes/origin/develop';
  write('model.ts', 'export const model = 2;\n');
  const left = commit(base);
  write('model.ts', 'export const model = 3;\n');
  const right = commit(base);
  const tree = git('write-tree');
  const merge = (a, b) => git('commit-tree', tree, '-p', a, '-p', b, '-m', 'Merge fixture');
  git('update-ref', target, merge(left, right));
  git('update-ref', 'HEAD', merge(right, left));
  assert.throws(() => candidateFiles(target, 'HEAD', root), /one common ancestor/iu);
});

test('rejects a stale checkout and a working copy that would mask the committed diff', (t) => {
  const { root, base, write, commit } = repository(t);
  write('model.ts', 'export const model = 2;\n');
  const head = commit(base);
  assert.throws(() => candidateFiles(base, base, root), /checked.out/iu);
  write('model.ts', 'export const model = 3;\n');
  assert.throws(() => candidateFiles(base, head, root), /working tree/iu);
});

test('rejects a manually changed projection without connecting to Planning DB', (t) => {
  const { root, base, write, commit } = repository(t);
  require('node:fs').mkdirSync(require('node:path').join(root, 'docs/planning/status'), {
    recursive: true,
  });
  write('docs/planning/status/system-governance-unit-index.units.yaml', 'version: 1\nunits: []\n');
  const head = commit(base);
  assert.throws(() => candidateFiles(base, head, root), /planning:db:export/u);
});
