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
