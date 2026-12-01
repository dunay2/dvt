import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { readImpactBaseline } from './component-impact-baseline.mjs';

const repoRootPath = fileURLToPath(new URL('../../', import.meta.url));
const headRef = execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: repoRootPath,
  encoding: 'utf8',
}).trim();
const candidate = { repoRootPath, baseRef: headRef, headRef };

test('reports the current contract-only route independently of observed consumers', async () => {
  const baseline = await readImpactBaseline({
    ...candidate,
    changedFiles: ['packages/@dvt/contracts/src/contracts/canvas/TransformSqlProjection.v1.ts'],
  });
  const { scope, ...execution } = baseline;
  assert.ok(scope.test.includes('postgres_capability_changed'));
  assert.ok(scope.contracts.includes('determinism_relevant'));
  assert.ok(scope.workflow.includes('security_analysis_relevant'));
  assert.ok(scope.pr_quality.includes('temporal_postgres_changed'));
  assert.deepEqual(execution, {
    workspaces: ['@dvt/contracts'],
    packages: ['@dvt/contracts', '@dvt/planner'],
    api: false,
    web: false,
    vitestPartitions: [],
    vitestFileCount: 0,
    vitestSuiteCommands: [],
    browserSpecs: [],
  });
});

test('reports the Web planner’s actual port witnesses and nonempty partitions', async () => {
  const baseline = await readImpactBaseline({
    ...candidate,
    changedFiles: ['apps/web/src/app/components/canvas/CanvasNodePortHandle.module.css'],
  });
  assert.deepEqual(baseline.workspaces, ['@dvt/web']);
  assert.deepEqual(baseline.packages, []);
  assert.equal(baseline.api, false);
  assert.equal(baseline.web, true);
  assert.deepEqual(baseline.scope.test, ['any_test', 'web']);
  assert.ok(baseline.scope.workflow.includes('security_analysis_relevant'));
  assert.ok(baseline.vitestPartitions.includes('unit'));
  assert.ok(baseline.vitestPartitions.includes('architecture'));
  assert.ok(
    baseline.vitestFileCount > 0 || baseline.vitestSuiteCommands.includes('pnpm run test:unit:run')
  );
  assert.deepEqual(baseline.browserSpecs, [
    'apps/web/cypress/e2e/canvas/canvas-node-ports.cy.ts',
    'apps/web/cypress/e2e/shell/canvas-workbench-coarse-pointer.cy.ts',
  ]);
});

test('refuses to attribute the checked-out policy and Web planner to another commit', async () => {
  await assert.rejects(
    readImpactBaseline({ ...candidate, headRef: '0'.repeat(40), changedFiles: [] }),
    /checkout.*head/iu
  );
});

test('reports the hosted full Web suite for mixed contract and global build changes', async () => {
  const baseline = await readImpactBaseline({
    ...candidate,
    changedFiles: [
      'packages/@dvt/contracts/src/contracts/canvas/TransformSqlProjection.v1.ts',
      'pnpm-lock.yaml',
    ],
  });
  assert.equal(baseline.api, true);
  assert.equal(baseline.web, true);
  assert.equal(baseline.vitestWorkflow, '.github/workflows/test.yml#web-frontend-tests');
  assert.equal(baseline.vitestPartitions, null);
  assert.equal(baseline.vitestFileCount, null);
  assert.equal(baseline.vitestSuiteCommands, null);
  assert.ok(baseline.browserSpecs.includes('apps/web/cypress/e2e/canvas/canvas-node-ports.cy.ts'));
});
