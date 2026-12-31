import { DbtCompileAnalysisRequestSchema, DbtProjectGraphProjectionSchema } from '@dvt/contracts';
import { describe, expect, it, vi, type Mock } from 'vitest';

import type {
  DbtProjectAnalysis,
  IDbtProjectAnalyzerPort,
} from '../../../../src/application/ports/dbtProjectAnalysis.js';
import { CompileDbtAnalysis } from '../../../../src/application/services/dbt/CompileDbtAnalysis.js';

const request = DbtCompileAnalysisRequestSchema.parse({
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
});
const scope = { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' };
const file = {
  uniqueId: request.uniqueId,
  resourceType: 'analysis',
  packageName: 'analytics',
  name: 'review',
  originalFilePath: request.originalFilePath,
  dependencyUniqueIds: ['model.analytics.orders'],
  fqn: ['analytics', 'analysis', 'review'],
} as const;
const projectRevision = {
  projectRoot: request.projectRoot,
  projectName: 'analytics',
  contentSetSha256: request.contentSetSha256,
  analyzedAt: '2026-12-20T12:00:00.000Z',
  analyzerVersion: 'v2',
  dbtVersion: '1.12.8',
};
const parsed: DbtProjectAnalysis = {
  status: 'valid',
  adapterType: 'postgres',
  projectRevision,
  analysisSha256: request.analysisSha256,
  resources: [],
  dependencies: [],
  diagnostics: [],
  analysisFiles: [file],
  semanticEvidence: {
    identities: [],
    files: [
      {
        path: file.originalFilePath,
        revisionSha256: request.fileSha256,
        kind: 'other',
        byteLength: 20,
      },
    ],
    regions: [],
    diagnostics: [],
  },
};
const graph = DbtProjectGraphProjectionSchema.parse({
  schemaVersion: 'dbt-project-graph-projection.v1',
  authorityBinding: {
    schemaVersion: 'canvas-authoring-authority-binding.v1',
    canvasId: request.canvasId,
    authority: { kind: 'dbt-project-files', projectRoot: request.projectRoot },
  },
  freshness: 'fresh',
  projectRevision,
  analysisSha256: request.analysisSha256,
  adapterType: 'postgres',
  nodes: [],
  edges: [],
  diagnostics: [],
  capabilities: { canPreview: true, canRun: true, codeOnlyResourceCount: 0 },
  executionTarget: {
    provider: 'temporal',
    adapter: 'postgres',
    targetName: request.targetName,
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: request.connectionId,
      provider: 'postgres',
    },
    resolutionSource: 'environment-default',
    credentialRef: 'env:DBT_PROFILES_DIR',
  },
});

function setup(): {
  query: CompileDbtAnalysis;
  analyze: Mock<IDbtProjectAnalyzerPort['analyze']>;
  compiled: DbtProjectAnalysis;
  resolveProject: Mock;
  projectValidatedAnalysis: Mock;
} {
  const compiled = { ...parsed, analysisFiles: [{ ...file, compiledSql: 'select 42' }] };
  const analyze = vi.fn<IDbtProjectAnalyzerPort['analyze']>().mockResolvedValue(compiled);
  const resolveProject = vi.fn().mockResolvedValue({ projection: graph, analysis: parsed });
  const projectValidatedAnalysis = vi.fn().mockResolvedValue(graph);
  const query = new CompileDbtAnalysis({
    projectGraph: { resolveProject, projectValidatedAnalysis },
    analyzer: { analyze },
  });
  return { query, analyze, compiled, resolveProject, projectValidatedAnalysis };
}

describe('CompileDbtAnalysis', () => {
  it('uses the exact manifest FQN, verified target and scoped source revision', async () => {
    const { query, analyze, resolveProject, projectValidatedAnalysis, compiled } = setup();
    const result = await query.execute({ scope, request });
    expect(result).toEqual({
      schemaVersion: 'dbt-compiled-analysis.v1',
      request,
      dependencyUniqueIds: file.dependencyUniqueIds,
      compiledSql: 'select 42',
    });
    expect(resolveProject).toHaveBeenCalledWith({ scope, canvasId: request.canvasId });
    expect(analyze).toHaveBeenCalledExactlyOnceWith({
      scope,
      projectRoot: request.projectRoot,
      expectedContentSetSha256: request.contentSetSha256,
      operation: {
        kind: 'compile',
        targetName: request.targetName,
        selectors: [
          'package:analytics,resource_type:analysis,file:review.sql,fqn:analytics.analysis.review',
        ],
      },
    });
    expect(projectValidatedAnalysis).toHaveBeenCalledWith(
      { scope, canvasId: request.canvasId },
      { scope, analysis: compiled }
    );
  });
  it.each([
    { targetName: 'dev' },
    { connectionId: 'foreign' },
    { canvasId: 'other' },
    { projectRoot: 'other' },
    { uniqueId: 'analysis.analytics.lost' },
    { originalFilePath: 'models/x.sql' },
    { fileSha256: 'd'.repeat(64) },
    { analysisSha256: 'e'.repeat(64) },
    { contentSetSha256: 'f'.repeat(64) },
  ])('rejects mismatched evidence %j before compiling', async (patch) => {
    const { query, analyze } = setup();
    await expect(
      query.execute({
        scope,
        request: DbtCompileAnalysisRequestSchema.parse({ ...request, ...patch }),
      })
    ).rejects.toThrow();
    expect(analyze).not.toHaveBeenCalled();
  });
  it.each([
    { freshness: 'stale-last-valid' },
    { executionTarget: undefined },
    { capabilities: { canPreview: false } },
  ])('blocks unavailable projection %j', async (patch) => {
    const { query, analyze, resolveProject } = setup();
    resolveProject.mockResolvedValue({ projection: { ...graph, ...patch }, analysis: parsed });
    await expect(query.execute({ scope, request })).rejects.toThrow();
    expect(analyze).not.toHaveBeenCalled();
  });
  it.each(
    [
      [],
      [file, file],
      [{ ...file, fqn: ['analytics', '*'] }],
      [{ ...file, packageName: 'other' }],
      [{ ...file, fqn: ['analytics', 'another', 'name'] }],
    ].map((analysisFiles) => ({ analysisFiles }))
  )('rejects an absent, ambiguous or non-literal selection %#', async ({ analysisFiles }) => {
    const { query, analyze, resolveProject } = setup();
    resolveProject.mockResolvedValue({ projection: graph, analysis: { ...parsed, analysisFiles } });
    await expect(query.execute({ scope, request })).rejects.toThrow();
    expect(analyze).not.toHaveBeenCalled();
  });
  it.each([
    { analysisFiles: [] },
    { analysisFiles: [file] },
    {
      analysisFiles: [
        { ...file, compiledSql: 'select 42' },
        {
          ...file,
          uniqueId: 'analysis.analytics.other',
          originalFilePath: 'analyses/other.sql',
          name: 'other',
          fqn: ['analytics', 'analysis', 'other'],
          compiledSql: 'select 13',
        },
      ],
    },
    { analysisFiles: [{ ...file, dependencyUniqueIds: [], compiledSql: 'select 1' }] },
    {
      analysisFiles: [{ ...file, fqn: ['analytics', 'other', 'review'], compiledSql: 'select 1' }],
    },
    { status: 'invalid' as const },
    { status: 'unavailable' as const },
    { projectRevision: { ...projectRevision, contentSetSha256: '0'.repeat(64) } },
  ])('rejects absent, invalid or superseded compilation %#', async (patch) => {
    const { query, analyze, compiled } = setup();
    analyze.mockResolvedValue({ ...compiled, ...patch });
    await expect(query.execute({ scope, request })).rejects.toThrow();
  });
  it('never sends a stale or invalid parse to the compiler', async () => {
    const { query, resolveProject, analyze } = setup();
    resolveProject.mockResolvedValue({
      projection: graph,
      analysis: { ...parsed, status: 'invalid' },
    });
    await expect(query.execute({ scope, request })).rejects.toThrow();
    expect(analyze).not.toHaveBeenCalled();
  });
  it('rejects a target changed during compilation', async () => {
    const { query, projectValidatedAnalysis } = setup();
    projectValidatedAnalysis.mockResolvedValue({ ...graph, executionTarget: undefined });
    await expect(query.execute({ scope, request })).rejects.toThrow();
  });
});
