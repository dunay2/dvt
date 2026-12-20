import { describe, expect, it } from 'vitest';

import {
  DbtCompileAnalysisRequestSchema,
  CompiledDbtAnalysisSchema,
} from '../src/contracts/dbt-project/CompiledDbtAnalysis.v1.js';

const request = {
  schemaVersion: 'dbt-compile-analysis-request.v1',
  canvasId: 'canvas-orders',
  projectRoot: 'analytics',
  contentSetSha256: 'a'.repeat(64),
  analysisSha256: 'b'.repeat(64),
  uniqueId: 'analysis.analytics.review',
  originalFilePath: 'analyses/review.sql',
  fileSha256: 'c'.repeat(64),
  targetName: 'production',
  connectionId: 'execution-warehouse',
} as const;
const response = {
  schemaVersion: 'dbt-compiled-analysis.v1',
  request,
  dependencyUniqueIds: ['model.analytics.orders'],
  compiledSql: 'select 42',
};

describe('standalone dbt analysis contract', () => {
  it('binds output to the saved file and target', () => {
    expect(CompiledDbtAnalysisSchema.parse(response)).toEqual(response);
  });
  it.each([
    { uniqueId: 'model.analytics.review' },
    { projectRoot: '../outside' },
    { selector: '+' },
    { fileSha256: '' },
    { originalFilePath: '../review.sql' },
    { sql: 'select 42' },
    { targetName: '' },
    { connectionId: '' },
  ])('rejects invalid selection %j', (patch) => {
    expect(DbtCompileAnalysisRequestSchema.safeParse({ ...request, ...patch }).success).toBe(false);
  });
  it.each([
    { compiledSql: ' ' },
    { compiledSql: 'x'.repeat(1024 * 1024 + 1) },
    { dependencyUniqueIds: ['x', 'x'] },
    { rawLog: 'internal' },
  ])('rejects invalid output %#', (patch) => {
    expect(CompiledDbtAnalysisSchema.safeParse({ ...response, ...patch }).success).toBe(false);
  });
});
