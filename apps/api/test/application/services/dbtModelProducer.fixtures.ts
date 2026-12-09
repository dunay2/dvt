/** Shared scoped dbt producer authority and compiled project fixtures. */
import {
  DbtProjectGraphProjectionSchema,
  type WorkspaceDbtModelReference,
  type WorkspaceGraphAuthoringNode,
  type DbtProjectGraphProjection,
} from '@dvt/contracts';
import { vi, type Mock } from 'vitest';

import {
  AUTHORIZATION_ACTION,
  buildEnvironmentAccessScope,
} from '../../../src/application/ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../../../src/application/ports/authContract.js';
import type { IDbtModelOutputTypes } from '../../../src/application/ports/dbtModelOutputTypes.js';
import type {
  DbtProjectAnalysis,
  IDbtProjectAnalyzerPort,
} from '../../../src/application/ports/dbtProjectAnalysis.js';
import type { ProjectDbtGraphFromFilesUseCase } from '../../../src/application/services/projectDbtGraphFromFilesUseCase.js';
import { ResolveDbtModelProducers } from '../../../src/application/services/resolveDbtModelProducers.js';
import { TenantId, ProjectId, EnvironmentId } from '../../../src/domain/auth/types.js';

export const scope = { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' };
export const context: AuthorizedExecutionContext = {
  principal: {
    principalId: 'user',
    subjectId: 'user',
    issuer: 'test',
    audience: 'test',
    principalType: 'user',
    expiresAt: new Date('2030-01-01T00:00:00Z'),
    rawScopes: [],
    assertedTenantIds: ['tenant'],
    assertedProjectIds: ['project'],
  },
  scope: buildEnvironmentAccessScope(
    TenantId.unsafe(scope.tenantId),
    ProjectId.unsafe(scope.projectId),
    EnvironmentId.unsafe(scope.environmentId)
  ),
  action: AUTHORIZATION_ACTION.workspaceGraphDraftView,
  requestId: 'request',
  authorizedAt: new Date('2026-11-04T00:00:00Z'),
};
export const binding = {
  schemaVersion: 'canvas-authoring-authority-binding.v1',
  canvasId: 'file-owner',
  authority: { kind: 'dbt-project-files', projectRoot: '.' },
} as const;
export const connectionRef = {
  schemaVersion: 'connection-ref.v1',
  provider: 'postgres',
  connectionId: 'warehouse',
} as const;
export const reference = {
  schemaVersion: 'workspace-dbt-model-reference.v1',
  canvasId: binding.canvasId,
  uniqueId: 'model.demo.clientes',
  relationId: 'assigned-relation',
  connectionRef,
  fields: [{ fieldId: 'assigned-client', name: 'client_id', dataType: 'text', nullable: true }],
} as const;
export const node: WorkspaceGraphAuthoringNode = {
  id: 'instance',
  name: 'Clientes',
  kind: 'transform',
  pluginId: 'dvt',
  role: 'transform',
  status: 'idle',
  tags: [],
  metadata: { dbtModelReference: reference },
};
type ModelFixture = Pick<WorkspaceDbtModelReference, 'uniqueId'> & {
  fields: readonly Pick<WorkspaceDbtModelReference['fields'][number], 'name' | 'dataType'>[];
};
export function fixture(
  sql = 'select client_id from raw.client',
  model: ModelFixture = reference
): Readonly<{
  resolver: ResolveDbtModelProducers;
  analyze: Mock<IDbtProjectAnalyzerPort['analyze']>;
  resolve: Mock;
  authorize: Mock;
  describeOutput: Mock<IDbtModelOutputTypes['describe']>;
  projectValidatedAnalysis: Mock<ProjectDbtGraphFromFilesUseCase['projectValidatedAnalysis']>;
  projection: DbtProjectGraphProjection;
}> {
  const resource = {
    uniqueId: model.uniqueId,
    resourceType: 'model',
    name: 'clientes',
    packageName: 'demo',
    columns: model.fields.map(({ name, dataType }) => ({ name, dataType })),
    tags: [],
    codeOnlyReasons: ['file-authority'],
    compiledSql: sql,
  } as const;
  const analysis: DbtProjectAnalysis = {
    status: 'valid',
    adapterType: 'postgres',
    projectRevision: {
      projectRoot: '.',
      projectName: 'demo',
      contentSetSha256: 'a'.repeat(64),
      analyzedAt: '2026-11-04T00:00:00.000Z',
      analyzerVersion: 'native-dbt',
      dbtVersion: '1.10.0',
    },
    analysisSha256: 'b'.repeat(64),
    resources: [
      {
        ...resource,
        columns: [...resource.columns],
        tags: [],
        codeOnlyReasons: [...resource.codeOnlyReasons],
      },
    ],
    dependencies: [],
    diagnostics: [],
    semanticEvidence: { files: [], identities: [], regions: [], diagnostics: [] },
  };
  const projection = DbtProjectGraphProjectionSchema.parse({
    schemaVersion: 'dbt-project-graph-projection.v1',
    adapterType: 'postgres',
    authorityBinding: binding,
    freshness: 'fresh',
    projectRevision: analysis.projectRevision,
    analysisSha256: analysis.analysisSha256,
    nodes: [
      {
        ...resource,
        compiledSql: undefined,
        codeOnlyReasons: undefined,
        visualEditability: { status: 'code_only', reasons: ['file-authority'] },
      },
    ].map(({ compiledSql: _sql, codeOnlyReasons: _reasons, ...model }) => model),
    edges: [],
    diagnostics: [],
    capabilities: { canPreview: true, canRun: true, codeOnlyResourceCount: 1 },
    executionTarget: {
      provider: 'temporal',
      adapter: 'postgres',
      targetName: 'default',
      connectionRef,
      resolutionSource: 'environment-default',
      credentialRef: 'env:DBT_PROFILES_DIR',
    },
  });
  const analyze = vi.fn<IDbtProjectAnalyzerPort['analyze']>().mockResolvedValue(analysis);
  const resolve = vi.fn().mockResolvedValue(binding);
  const projectValidatedAnalysis = vi
    .fn<ProjectDbtGraphFromFilesUseCase['projectValidatedAnalysis']>()
    .mockImplementation(async (input) => {
      input.onVerifiedTarget?.({ database: 'demo', credentialRef: 'env:WAREHOUSE' });
      return projection;
    });
  const describeOutput = vi
    .fn<IDbtModelOutputTypes['describe']>()
    .mockResolvedValue(new Map(model.fields.map(({ name, dataType }) => [name, dataType])));
  const authorize = vi.fn().mockResolvedValue({ ok: true, context });
  return {
    resolver: new ResolveDbtModelProducers({
      outputTypes: { describe: describeOutput },
      analyzer: { analyze },
      authorityPolicy: { resolve },
      projectGraph: { projectValidatedAnalysis },
      authorizer: { authorize },
    }),
    analyze,
    resolve,
    authorize,
    describeOutput,
    projectValidatedAnalysis,
    projection,
  };
}
