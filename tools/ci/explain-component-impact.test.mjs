import assert from 'node:assert/strict';
import test from 'node:test';
import { explainSelectedImpact, pilotContract } from './explain-component-impact.mjs';

const candidate = {
  repoRootPath: '.',
  baseRef: 'base',
  headRef: 'head',
  changedFiles: [pilotContract],
  candidatePaths: new Set([pilotContract, 'test.ts']),
};
const baseline = { packages: [], web: false };
const authority = {
  providers: [{ id: 'Contract', tests: ['test.ts'] }],
  relations: [],
  bindings: [],
};
const observe = ({ revision }) => ({ revision, consumers: [], uncertainties: [] });

test('keeps the existing selection for CSS without opening the architecture database', async () => {
  const never = () => assert.fail('unselected contract evidence');
  const result = await explainSelectedImpact(
    { ...candidate, changedFiles: ['port.css'] },
    {
      readBaseline: () => baseline,
      observe,
      readAuthority: never,
    }
  );
  assert.equal(result.proposed.mode, 'retain-baseline');
  assert.equal(result.baseline, baseline);
});

test('compares both immutable endpoints and reports the verified tests separately', async () => {
  const calls = [];
  const result = await explainSelectedImpact(candidate, {
    readBaseline: () => baseline,
    readAuthority: () => authority,
    readMembership: () => new Set(['test.ts']),
    observe(options) {
      calls.push(options.revision);
      return observe(options);
    },
  });
  assert.deepEqual(calls, ['base', 'head']);
  assert.deepEqual(result.proposed.requiredTests, ['test.ts']);
});

test('unavailable authority widens the comparison and never leaks a connection string', async () => {
  const result = await explainSelectedImpact(candidate, {
    readBaseline: () => baseline,
    observe,
    readAuthority() {
      throw new Error('secret-connection-string');
    },
  });
  assert.equal(result.proposed.mode, 'exhaustive');
  assert.equal(result.proposed.findings[0].code, 'planning-db-unavailable');
  assert.doesNotMatch(JSON.stringify(result), /secret-connection-string/);
});
