import type { CanvasAuthoringAuthorityBinding, DbtExecutionTargetIdentity } from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';

import type { IDbtExecutionConnectionBindingVerifier } from '../../src/application/ports/dbtExecutionTarget.js';
import type {
  DbtProjectAnalysis,
  IDbtProjectAnalyzerPort,
} from '../../src/application/ports/dbtProjectAnalysis.js';
import { DbtProjectFileAuthorityRequiredError } from '../../src/application/ports/dbtProjectImport.js';
import { WarehouseConnectionNotFoundError } from '../../src/application/ports/warehouseSourceImport.js';
import { ProjectDbtGraphFromFilesUseCase } from '../../src/application/services/projectDbtGraphFromFilesUseCase.js';

const SCOPE = {
  tenantId: 'tenant-a',
  projectId: 'project-a',
  environmentId: 'env-a',
} as const;

const FILE_AUTHORITY: CanvasAuthoringAuthorityBinding = {
  schemaVersion: 'canvas-authoring-authority-binding.v1',
  canvasId: 'canvas-orders',
  authority: { kind: 'dbt-project-files', projectRoot: 'analytics' },
};

function analyzerResult(status: 'valid' | 'invalid' | 'unavailable' = 'valid'): DbtProjectAnalysis {
  return {
    status,
    adapterType: 'postgres',
    projectRevision: {
      projectRoot: 'analytics',
      projectName: 'analytics',
      contentSetSha256: 'a'.repeat(64),
      analyzedAt: '2026-07-13T10:00:00.000Z',
      analyzerVersion: 'dvt-dbt-analyzer.v1',
      dbtVersion: '1.10.0',
    },
    analysisSha256: 'b'.repeat(64),
    resources:
      status === 'valid'
        ? [
            {
              uniqueId: 'source.analytics.raw.orders',
              resourceType: 'source' as const,
              name: 'orders',
              packageName: 'analytics',
              originalFilePath: 'models/sources.yml',
              descriptionFilePath: 'models/sources.yml',
              sourceName: 'raw',
              sourceIdentityRef: {
                database: 'analytics',
                connectionId: 'warehouse-prod',
                schema: 'raw',
                databaseUser: 'warehouse_reader',
              },
              sourceTableDeclaration: {
                uniqueId: 'source.analytics.raw.orders',
                filePath: 'models/sources.yml',
                sourceName: 'raw',
                tableName: 'orders',
                database: 'analytics',
                schema: 'raw',
              },
              columns: [{ name: 'order_id', dataType: 'integer' }],
              tags: ['raw'],
              codeOnlyReasons: ['phase_two_read_only_projection'],
            },
            {
              uniqueId: 'model.analytics.orders',
              runParameters: [
                {
                  name: 'minimum',
                  type: 'integer',
                  environmentDefaults: { 'env-a': 2, 'other-env': 5 },
                },
              ],
              resourceType: 'model' as const,
              name: 'orders',
              packageName: 'analytics',
              originalFilePath: 'models/orders.sql',
              descriptionFilePath: 'models/schema.yml',
              materialized: 'table',
              columns: [],
              tags: [],
              codeOnlyReasons: ['phase_two_read_only_projection'],
            },
          ]
        : [],
    dependencies:
      status === 'valid'
        ? [
            {
              sourceUniqueId: 'source.analytics.raw.orders',
              targetUniqueId: 'model.analytics.orders',
              relation: 'dependency' as const,
            },
          ]
        : [],
    diagnostics:
      status === 'valid'
        ? []
        : [
            {
              code: status === 'invalid' ? 'dbt_project_invalid' : 'dbt_analyzer_unavailable',
              severity: 'error' as const,
              message: status === 'invalid' ? 'Invalid dbt project.' : 'dbt is unavailable.',
            },
          ],
    semanticEvidence: {
      files: [],
      identities: [],
      regions: [],
      diagnostics: [],
    },
  };
}

const EXECUTION_TARGET: DbtExecutionTargetIdentity = {
  provider: 'temporal',
  adapter: 'postgres',
  targetName: 'production',
  connectionRef: {
    schemaVersion: 'connection-ref.v1',
    connectionId: 'execution-warehouse',
    provider: 'postgres',
  },
  resolutionSource: 'environment-default',
  credentialRef: 'env:DBT_PROFILES_DIR',
};

function buildUseCase(
  analyze: IDbtProjectAnalyzerPort['analyze'],
  binding = FILE_AUTHORITY,
  executionTarget: DbtExecutionTargetIdentity | null = EXECUTION_TARGET,
  verifyExecutionBinding: IDbtExecutionConnectionBindingVerifier['verify'] = async () => true
): {
  readonly useCase: ProjectDbtGraphFromFilesUseCase;
  readonly resolve: ReturnType<typeof vi.fn>;
  readonly getConnection: ReturnType<typeof vi.fn>;
  readonly listConnections: ReturnType<typeof vi.fn>;
  readonly readSourceRevision: ReturnType<typeof vi.fn>;
} {
  const resolve = vi.fn().mockResolvedValue(binding);
  const getConnection = vi.fn(async (_scope, connectionId: string) => ({
    id: connectionId,
    name:
      connectionId === 'execution-warehouse'
        ? 'DBT execution warehouse'
        : 'Current production warehouse',
    type: 'postgres' as const,
    database: 'analytics',
    credentialRef: 'env:DBT_PROFILES_DIR',
    sourceObjects: [],
  }));
  const listConnections = vi.fn().mockResolvedValue([]);
  const readSourceRevision = vi.fn().mockResolvedValue('a'.repeat(64));
  return {
    useCase: new ProjectDbtGraphFromFilesUseCase({
      analyzer: { analyze },
      sourceRevisionReader: { readSourceRevision },
      authorityPolicy: { resolve },
      executionConnectionBindingVerifier: { verify: vi.fn(verifyExecutionBinding) },
      executionTargetResolver: { resolve: () => executionTarget },
      connectionCatalog: { getConnection, listConnections },
    }),
    resolve,
    getConnection,
    listConnections,
    readSourceRevision,
  };
}

describe('ProjectDbtGraphFromFilesUseCase', () => {
  it('keeps standalone SQL files apart from executable nodes and the stored graph', async () => {
    const file = {
      uniqueId: 'analysis.analytics.review',
      name: 'review',
      originalFilePath: 'analyses/review.sql',
      dependencyUniqueIds: ['model.analytics.orders'],
    };
    const analysis = {
      ...analyzerResult(),
      analysisFiles: [
        {
          ...file,
          resourceType: 'analysis',
          packageName: 'analytics',
          fqn: ['analytics', 'analysis', 'review'],
          compiledSql: 'select private from internal',
        },
      ],
    };
    const { useCase } = buildUseCase(vi.fn().mockResolvedValue(analysis));
    const input = { scope: SCOPE, canvasId: FILE_AUTHORITY.canvasId };
    const legacy = await useCase.execute(input);
    expect(legacy.analysisFiles).toBeUndefined();
    const catalog = await useCase.execute({ ...input, includeAnalysisFiles: true });
    expect(catalog.analysisFiles).toEqual([file]);
    expect(catalog.nodes).toEqual(legacy.nodes);
    expect(catalog.edges).toEqual(legacy.edges);
    expect(JSON.stringify(catalog)).not.toContain('private');
  });
  it('projects the same graph from scoped validated analysis without reanalyzing', async () => {
    const analysis = analyzerResult();
    const analyze = vi.fn().mockResolvedValue(analysis);
    const { useCase, readSourceRevision } = buildUseCase(analyze);
    const input = {
      scope: SCOPE,
      canvasId: FILE_AUTHORITY.canvasId,
      includeGovernedSourceIdentity: true,
    };
    const fresh = await useCase.execute(input);
    expect(readSourceRevision).not.toHaveBeenCalled();
    analyze.mockClear();
    await expect(
      useCase.projectValidatedAnalysis(input, { scope: SCOPE, analysis })
    ).resolves.toEqual(fresh);
    expect(analyze).not.toHaveBeenCalled();
    expect(readSourceRevision).toHaveBeenCalledWith({ scope: SCOPE, projectRoot: 'analytics' });
  });

  it.each([
    { reason: 'another tenant', scope: { ...SCOPE, tenantId: 'another' }, status: 'valid' },
    { reason: 'another project', scope: { ...SCOPE, projectId: 'another' }, status: 'valid' },
    {
      reason: 'another environment',
      scope: { ...SCOPE, environmentId: 'another' },
      status: 'valid',
    },
    { reason: 'invalid analysis', scope: SCOPE, status: 'invalid' },
    { reason: 'unavailable analysis', scope: SCOPE, status: 'unavailable' },
  ] as const)(
    'rejects $reason before resolving authority or reading files',
    async ({ scope, status }) => {
      const analyze = vi.fn();
      const { useCase, readSourceRevision, resolve } = buildUseCase(analyze);
      await expect(
        useCase.projectValidatedAnalysis(
          { scope: SCOPE, canvasId: FILE_AUTHORITY.canvasId },
          { scope, analysis: analyzerResult(status) }
        )
      ).rejects.toThrow('fresh projection');
      expect(resolve).not.toHaveBeenCalled();
      expect(readSourceRevision).not.toHaveBeenCalled();
      expect(analyze).not.toHaveBeenCalled();
    }
  );

  it('rejects validated analysis for another persisted project root', async () => {
    const analyze = vi.fn();
    const { useCase, readSourceRevision, resolve } = buildUseCase(analyze, {
      ...FILE_AUTHORITY,
      authority: { kind: 'dbt-project-files', projectRoot: 'another' },
    });
    await expect(
      useCase.projectValidatedAnalysis(
        { scope: SCOPE, canvasId: FILE_AUTHORITY.canvasId },
        { scope: SCOPE, analysis: analyzerResult() }
      )
    ).rejects.toThrow('fresh projection');
    expect(resolve).toHaveBeenCalledOnce();
    expect(readSourceRevision).not.toHaveBeenCalled();
    expect(analyze).not.toHaveBeenCalled();
  });

  it('refuses current graph authority even when a valid file analysis is available', async () => {
    const { useCase, readSourceRevision } = buildUseCase(vi.fn(), {
      ...FILE_AUTHORITY,
      authority: { kind: 'graph-draft' },
    });
    await expect(
      useCase.projectValidatedAnalysis(
        { scope: SCOPE, canvasId: FILE_AUTHORITY.canvasId },
        { scope: SCOPE, analysis: analyzerResult() }
      )
    ).rejects.toBeInstanceOf(DbtProjectFileAuthorityRequiredError);
    expect(readSourceRevision).not.toHaveBeenCalled();
  });

  it('preserves failure to resolve persisted authority before reading source revision', async () => {
    const { useCase, readSourceRevision, resolve } = buildUseCase(vi.fn());
    resolve.mockRejectedValue(new Error('Persisted authority is missing'));
    await expect(
      useCase.projectValidatedAnalysis(
        { scope: SCOPE, canvasId: FILE_AUTHORITY.canvasId },
        { scope: SCOPE, analysis: analyzerResult() }
      )
    ).rejects.toThrow('Persisted authority is missing');
    expect(readSourceRevision).not.toHaveBeenCalled();
  });

  it('projects analyzer resources by dbt unique_id without draft semantic input', async () => {
    const analyze = vi.fn().mockResolvedValue(analyzerResult());
    const { useCase, resolve } = buildUseCase(analyze);

    const projection = await useCase.execute({
      scope: SCOPE,
      canvasId: FILE_AUTHORITY.canvasId,
      includeGovernedSourceIdentity: true,
    });

    expect(analyze).toHaveBeenCalledWith({ scope: SCOPE, projectRoot: 'analytics' });
    expect(resolve).toHaveBeenCalledWith({ ...SCOPE, canvasId: FILE_AUTHORITY.canvasId });
    expect(projection.nodes).toMatchObject([
      {
        uniqueId: 'model.analytics.orders',
        runParameters: [{ name: 'minimum', type: 'integer', environmentDefaults: { 'env-a': 2 } }],
        visualEditability: { status: 'partially_editable', operations: ['yaml_description'] },
      },
      {
        uniqueId: 'source.analytics.raw.orders',
        resourceType: 'source',
        name: 'orders',
        sourceName: 'raw',
        originalFilePath: 'models/sources.yml',
        sourceIdentity: {
          database: 'analytics',
          connectionName: 'Current production warehouse',
          schema: 'raw',
          databaseUser: 'warehouse_reader',
        },
        visualEditability: { status: 'partially_editable', operations: ['yaml_description'] },
      },
    ]);
    expect(projection.edges).toEqual([
      {
        id: 'source.analytics.raw.orders->model.analytics.orders:dependency',
        sourceUniqueId: 'source.analytics.raw.orders',
        targetUniqueId: 'model.analytics.orders',
        relation: 'dependency',
      },
    ]);
    expect(projection.capabilities).toEqual({
      canPreview: true,
      canRun: true,
      codeOnlyResourceCount: 0,
    });
    expect(projection.adapterType).toBe('postgres');
    expect(projection.executionTarget).toEqual(EXECUTION_TARGET);
  });

  it('resolves each stable source connection once per projection', async () => {
    const analysis = analyzerResult();
    const source = analysis.resources.find((resource) => resource.resourceType === 'source');
    expect(source).toBeDefined();
    const analyze = vi.fn().mockResolvedValue({
      ...analysis,
      resources: [
        ...analysis.resources,
        { ...source!, uniqueId: 'source.analytics.raw.customers', name: 'customers' },
      ],
    });
    const { useCase, getConnection } = buildUseCase(analyze);

    await useCase.execute({
      scope: SCOPE,
      canvasId: FILE_AUTHORITY.canvasId,
      includeGovernedSourceIdentity: true,
    });

    expect(getConnection).toHaveBeenCalledTimes(2);
    expect(getConnection).toHaveBeenCalledWith(SCOPE, 'warehouse-prod');
    expect(getConnection).toHaveBeenCalledWith(SCOPE, 'execution-warehouse');
  });

  it('resolves only the execution connection when governed source identity is omitted', async () => {
    const analyze = vi.fn().mockResolvedValue(analyzerResult());
    const { useCase, getConnection } = buildUseCase(analyze);

    const projection = await useCase.execute({
      scope: SCOPE,
      canvasId: FILE_AUTHORITY.canvasId,
    });

    expect(getConnection).toHaveBeenCalledTimes(1);
    expect(getConnection).toHaveBeenCalledWith(SCOPE, 'execution-warehouse');
    expect(projection.nodes).toEqual([
      expect.objectContaining({ uniqueId: 'model.analytics.orders' }),
      expect.not.objectContaining({ sourceIdentity: expect.anything() }),
    ]);
  });

  it.each(['invalid', 'unavailable'] as const)(
    'returns explicit %s projection without executable fallback',
    async (status) => {
      const { useCase } = buildUseCase(vi.fn().mockResolvedValue(analyzerResult(status)));

      const projection = await useCase.execute({ scope: SCOPE, canvasId: FILE_AUTHORITY.canvasId });

      expect(projection.freshness).toBe(status);
      expect(projection.nodes).toEqual([]);
      expect(projection.capabilities.canPreview).toBe(false);
      expect(projection.capabilities.canRun).toBe(false);
      expect(projection.diagnostics).toHaveLength(1);
    }
  );

  it.each([
    { target: null, diagnostic: 'dbt_execution_target_unavailable' },
    {
      target: {
        provider: 'temporal',
        adapter: 'snowflake',
        targetName: 'production',
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          connectionId: 'snowflake-execution',
          provider: 'snowflake',
        },
        resolutionSource: 'environment-default',
        credentialRef: 'env:DBT_PROFILES_DIR',
      },
      diagnostic: 'dbt_execution_target_adapter_mismatch',
    },
  ] as const)(
    'blocks execution with actionable target diagnostic $diagnostic',
    async ({ target, diagnostic }) => {
      const { useCase } = buildUseCase(
        vi.fn().mockResolvedValue(analyzerResult()),
        FILE_AUTHORITY,
        target
      );

      const projection = await useCase.execute({ scope: SCOPE, canvasId: FILE_AUTHORITY.canvasId });

      expect(projection.capabilities).toMatchObject({ canPreview: false, canRun: false });
      expect(projection.diagnostics).toContainEqual(
        expect.objectContaining({ code: diagnostic, severity: 'error' })
      );
    }
  );

  it('projects a uniquely verified workspace connection when the configured ID is absent', async () => {
    const { useCase, getConnection, listConnections } = buildUseCase(
      vi.fn().mockResolvedValue(analyzerResult()),
      FILE_AUTHORITY,
      undefined,
      vi.fn(async ({ connectionCredentialRef }) => connectionCredentialRef === 'postgres:approved')
    );
    getConnection
      .mockRejectedValueOnce(new WarehouseConnectionNotFoundError('execution-warehouse'))
      .mockResolvedValueOnce({
        id: 'qa-warehouse',
        type: 'postgres',
        database: 'analytics',
        credentialRef: 'postgres:approved',
      })
      .mockResolvedValueOnce({
        id: 'unrelated-warehouse',
        type: 'postgres',
        database: 'elsewhere',
        credentialRef: 'postgres:other',
      });
    listConnections.mockResolvedValue([
      { id: 'qa-warehouse', type: 'postgres' },
      { id: 'unrelated-warehouse', type: 'postgres' },
    ]);
    const onVerifiedTarget = vi.fn();

    const projection = await useCase.execute({
      scope: SCOPE,
      canvasId: FILE_AUTHORITY.canvasId,
      onVerifiedTarget,
    });

    expect(listConnections).toHaveBeenCalledWith(SCOPE);
    expect(projection.executionTarget?.connectionRef.connectionId).toBe('qa-warehouse');
    expect(projection.capabilities).toMatchObject({ canPreview: true, canRun: true });
    expect(projection.diagnostics).toEqual([]);
    expect(onVerifiedTarget).toHaveBeenCalledWith({
      database: 'analytics',
      credentialRef: 'postgres:approved',
    });
  });

  it('blocks execution when there are two verified workspace connections for the profile', async () => {
    const { useCase, getConnection, listConnections } = buildUseCase(
      vi.fn().mockResolvedValue(analyzerResult())
    );
    getConnection.mockRejectedValueOnce(
      new WarehouseConnectionNotFoundError('execution-warehouse')
    );
    listConnections.mockResolvedValue([
      { id: 'warehouse-one', type: 'postgres' },
      { id: 'warehouse-two', type: 'postgres' },
    ]);

    const projection = await useCase.execute({ scope: SCOPE, canvasId: FILE_AUTHORITY.canvasId });

    expect(projection.capabilities).toMatchObject({ canPreview: false, canRun: false });
    expect(projection.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'dbt_execution_connection_ambiguous' })
    );
  });

  it.each([
    { missing: true, code: 'dbt_execution_connection_missing' },
    { missing: false, code: 'dbt_execution_connection_binding_invalid' },
  ])('blocks execution with $code', async ({ missing, code }) => {
    const { useCase, getConnection, listConnections } = buildUseCase(
      vi.fn().mockResolvedValue(analyzerResult()),
      FILE_AUTHORITY,
      EXECUTION_TARGET,
      async () => false
    );
    if (missing) {
      getConnection.mockRejectedValue(new WarehouseConnectionNotFoundError('execution-warehouse'));
    }

    const projection = await useCase.execute({ scope: SCOPE, canvasId: FILE_AUTHORITY.canvasId });

    expect(listConnections).toHaveBeenCalledTimes(missing ? 1 : 0);
    expect(projection.capabilities).toMatchObject({ canPreview: false, canRun: false });
    expect(projection.diagnostics).toContainEqual(
      expect.objectContaining({ code, severity: 'error' })
    );
  });

  it('rejects graph-draft authority instead of inferring file authority', async () => {
    const analyze = vi.fn();
    const { useCase } = buildUseCase(analyze, {
      schemaVersion: 'canvas-authoring-authority-binding.v1',
      canvasId: 'canvas-orders',
      authority: { kind: 'graph-draft' },
    });

    await expect(
      useCase.execute({
        scope: SCOPE,
        canvasId: 'canvas-orders',
      })
    ).rejects.toThrow('dbt-project-files authority');
    expect(analyze).not.toHaveBeenCalled();
  });
});
