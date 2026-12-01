import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readImpactTestMembership } from './component-impact-test-membership.mjs';

test('admits only test files collected by the candidate suites and merge browser catalog', async () => {
  const repoRootPath = fileURLToPath(new URL('../../', import.meta.url));
  const admitted = [
    'apps/api/test/entrypoints/http/canvasTransformSqlRoutes.test.ts',
    'apps/api/test/integration/dbtProjectRootRelocation.integration.test.ts',
    'packages/@dvt/contracts/test/canvas/TransformSqlProjection.v1.test.ts',
    'apps/web/src/app/services/canvas/canvasTransformSql.api.test.ts',
    'apps/web/src/testing/liveRunLocationConsumer.architecture.test.ts',
    'apps/web/cypress/e2e/sql/sql-worksheet.cy.ts',
  ];
  const outside = [
    'README.md',
    'apps/api/src/entrypoints/http/canvasTransformSqlRoutes.ts',
    'packages/@dvt/contracts/test/canvas/TransformSqlProjection.v1.test',
    'apps/web/cypress/e2e/canvas/canvas-large-graph.nightly.cy.ts',
    'apps/web/src/testing/missing.test.ts',
  ];
  assert.deepEqual(
    await readImpactTestMembership({ repoRootPath, paths: [...admitted, ...outside] }),
    new Set(admitted)
  );
});
