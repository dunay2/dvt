import assert from 'node:assert/strict';
import test from 'node:test';

import { compareContractImpact } from './component-impact-comparison.mjs';

const contract = 'packages/contracts/projection.ts';
const testPath = 'apps/web/view.test.ts';
const consumer = { path: 'apps/web/view.ts', symbols: ['Projection'] };
const snapshot = { revision: 'head', consumers: [consumer], uncertainties: [] };
const edge = { id: 'web-contract', owner: 'Web', type: 'depends_on', status: 'implemented' };
const authority = {
  providers: [{ id: 'Contracts', tests: ['contract.test.ts'] }],
  relations: [edge, { id: 'parent', owner: 'Root', type: 'contains', status: 'implemented' }],
  bindings: [{ path: consumer.path, owner: 'Web', tests: [testPath] }],
};
function compare(changes = {}) {
  return compareContractImpact({
    contractPath: contract,
    observations: [snapshot],
    authority,
    candidatePaths: new Set(['contract.test.ts', testPath, consumer.path, contract]),
    admittedTests: new Set(['contract.test.ts', testPath]),
    ...changes,
  });
}

test('retains the provider and each observed consumer proof with the implemented relation', () => {
  const result = compare();
  assert.equal(result.mode, 'add-required-tests');
  assert.deepEqual(result.requiredTests, [testPath, 'contract.test.ts']);
  assert.deepEqual(result.findings, []);
  assert.equal(result.consumers[0].relationId, edge.id);
});

test('missing or proposed dependencies widen even when the ordinary CI selection misses Web', () => {
  for (const relations of [
    [],
    [{ ...edge, status: 'proposed' }],
    [{ ...edge, type: 'contains' }],
  ]) {
    const result = compare({ authority: { ...authority, relations } });
    assert.equal(result.mode, 'exhaustive');
    assert.ok(result.findings.some(({ code }) => code === 'unverified-dependency'));
    assert.ok(result.requiredTests.includes(testPath));
  }
});

test('a declared dependency without an observed consumer is visible in the report', () => {
  const result = compare({ observations: [{ ...snapshot, consumers: [] }] });
  assert.equal(result.mode, 'exhaustive');
  assert.ok(result.findings.some(({ code }) => code === 'unobserved-dependency'));
});

test('a base-only import retains its proofs and exposes a stale edge at head', () => {
  const result = compare({
    observations: [
      { ...snapshot, revision: 'base' },
      { ...snapshot, consumers: [] },
    ],
  });
  assert.ok(result.requiredTests.includes(testPath));
  assert.ok(result.findings.some(({ code }) => code === 'unobserved-dependency'));
});

test('a tracked document cannot discharge a test obligation', () => {
  const result = compare({
    authority: { ...authority, providers: [{ id: 'Contracts', tests: ['README.md'] }] },
    candidatePaths: new Set([contract, testPath, 'README.md']),
  });
  assert.ok(result.findings.some(({ code }) => code === 'uncollected-test'));
  assert.ok(!result.requiredTests.includes('README.md'));
});

test('a possible import inside a collected test adds that whole test to the obligations', () => {
  const result = compare({
    observations: [{ ...snapshot, uncertainties: [{ path: testPath, reason: 'opaque-import' }] }],
  });
  assert.equal(result.mode, 'add-required-tests');
  assert.deepEqual(result.additionalTestReasons, [
    { revision: 'head', path: testPath, reason: 'opaque-import' },
  ]);
  assert.ok(result.requiredTests.includes(testPath));
});

test('preserves evidence for consumers removed since base and detects deleted proofs', () => {
  const result = compare({
    observations: [
      { ...snapshot, revision: 'base' },
      { ...snapshot, consumers: [] },
    ],
    candidatePaths: new Set([contract, 'contract.test.ts']),
  });
  assert.equal(result.mode, 'exhaustive');
  assert.deepEqual(result.consumers[0].revisions, ['base']);
  assert.ok(result.findings.some(({ code }) => code === 'missing-test'));
  assert.ok(!result.requiredTests.includes(testPath));
});

test('an unresolved owner, changed provider or incomplete scan cannot authorize narrower coverage', () => {
  for (const changes of [
    { authority: { ...authority, providers: [] } },
    { authority: { ...authority, bindings: [] } },
    {
      authority: {
        ...authority,
        bindings: [...authority.bindings, { ...authority.bindings[0], owner: 'Other' }],
      },
    },
    {
      observations: [
        { ...snapshot, uncertainties: [{ path: 'other.ts', reason: 'unresolved-import' }] },
      ],
    },
  ])
    assert.equal(compare(changes).mode, 'exhaustive');
});
