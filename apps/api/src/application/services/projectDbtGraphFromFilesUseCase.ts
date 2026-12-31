import {
  DbtProjectGraphProjectionSchema,
  type CanvasAuthoringAuthorityBinding,
  type DbtProjectGraphProjection,
} from '@dvt/contracts';

import type {
  IDbtExecutionConnectionBindingVerifier,
  IDbtExecutionTargetResolver,
} from '../ports/dbtExecutionTarget.js';
import type { DbtModelOutputTarget } from '../ports/dbtModelOutputTypes.js';
import type {
  DbtProjectAnalysis,
  IDbtProjectAnalyzerPort,
  IDbtProjectSourceRevisionReader,
  ScopedDbtProjectAnalysis,
} from '../ports/dbtProjectAnalysis.js';
import {
  DbtProjectFileAuthorityRequiredError,
  DbtProjectImportProjectionError,
} from '../ports/dbtProjectImport.js';
import type { IWarehouseConnectionCatalog } from '../ports/warehouseSourceImport.js';
import type { WorkspaceStorageScope } from '../ports/workspaceFiles.js';

import type { CanvasAuthoringAuthorityPolicy } from './canvasAuthoringAuthorityPolicy.js';
import { resolveProjectExecution } from './dbtProjectGraphExecution.js';
import { projectDbtGraphNodes } from './dbtProjectGraphNodes.js';

export { resolveSourceIdentity } from './dbtProjectGraphNodes.js';

export type ProjectDbtGraphFromFilesInput = Readonly<{
  scope: WorkspaceStorageScope;
  canvasId: string;
  includeGovernedSourceIdentity?: boolean;
  includeAnalysisFiles?: boolean;
  onVerifiedTarget?: (target: DbtModelOutputTarget) => void;
}>;

type FileAuthorityBinding = CanvasAuthoringAuthorityBinding &
  Readonly<{
    authority: Extract<CanvasAuthoringAuthorityBinding['authority'], { kind: 'dbt-project-files' }>;
  }>;

function projectAnalysisFiles(analysis: DbtProjectAnalysis) {
  return analysis.analysisFiles?.map(
    ({ uniqueId, originalFilePath, name, dependencyUniqueIds }) => ({
      uniqueId,
      originalFilePath,
      name,
      dependencyUniqueIds,
    })
  );
}

export class ProjectDbtGraphFromFilesUseCase {
  public constructor(
    private readonly deps: {
      readonly analyzer: IDbtProjectAnalyzerPort;
      readonly sourceRevisionReader: IDbtProjectSourceRevisionReader;
      readonly authorityPolicy: Pick<CanvasAuthoringAuthorityPolicy, 'resolve'>;
      readonly executionTargetResolver: IDbtExecutionTargetResolver;
      readonly executionConnectionBindingVerifier: IDbtExecutionConnectionBindingVerifier;
      readonly connectionCatalog: Pick<
        IWarehouseConnectionCatalog,
        'getConnection' | 'listConnections'
      >;
    }
  ) {}

  public async execute(input: ProjectDbtGraphFromFilesInput): Promise<DbtProjectGraphProjection> {
    return (await this.resolveProject(input)).projection;
  }

  public async resolveProject(
    input: ProjectDbtGraphFromFilesInput
  ): Promise<Readonly<{ projection: DbtProjectGraphProjection; analysis: DbtProjectAnalysis }>> {
    const authorityBinding = await this.resolveFileAuthority(input);
    const analysis = await this.deps.analyzer.analyze({
      scope: input.scope,
      projectRoot: authorityBinding.authority.projectRoot,
    });
    return { projection: await this.projectAnalysis(input, authorityBinding, analysis), analysis };
  }

  public async projectValidatedAnalysis(
    input: ProjectDbtGraphFromFilesInput,
    scopedAnalysis: ScopedDbtProjectAnalysis
  ): Promise<DbtProjectGraphProjection> {
    const { scope, analysis } = scopedAnalysis;
    const scopeMatches = (['tenantId', 'projectId', 'environmentId'] as const).every(
      (key) => scope[key] === input.scope[key]
    );
    if (!scopeMatches || analysis.status !== 'valid') {
      throw new DbtProjectImportProjectionError();
    }
    const authorityBinding = await this.resolveFileAuthority(input);
    if (analysis.projectRevision.projectRoot !== authorityBinding.authority.projectRoot) {
      throw new DbtProjectImportProjectionError();
    }
    const currentRevision = await this.deps.sourceRevisionReader.readSourceRevision({
      scope: input.scope,
      projectRoot: authorityBinding.authority.projectRoot,
    });
    if (currentRevision !== analysis.projectRevision.contentSetSha256) {
      throw new DbtProjectImportProjectionError();
    }
    return this.projectAnalysis(input, authorityBinding, analysis);
  }

  private async resolveFileAuthority(
    input: ProjectDbtGraphFromFilesInput
  ): Promise<FileAuthorityBinding> {
    const authorityBinding = await this.deps.authorityPolicy.resolve({
      ...input.scope,
      canvasId: input.canvasId,
    });
    if (authorityBinding.authority.kind !== 'dbt-project-files') {
      throw new DbtProjectFileAuthorityRequiredError();
    }

    return { ...authorityBinding, authority: authorityBinding.authority };
  }

  private async projectAnalysis(
    input: ProjectDbtGraphFromFilesInput,
    authorityBinding: FileAuthorityBinding,
    analysis: DbtProjectAnalysis
  ): Promise<DbtProjectGraphProjection> {
    const connectionLookups = new Map<
      string,
      ReturnType<IWarehouseConnectionCatalog['getConnection']>
    >();
    const nodes = await projectDbtGraphNodes({
      input,
      analysis,
      connectionCatalog: this.deps.connectionCatalog,
      connectionLookups,
    });
    const edges = analysis.dependencies
      .map((dependency) => ({
        id: `${dependency.sourceUniqueId}->${dependency.targetUniqueId}:${dependency.relation}`,
        ...dependency,
      }))
      .sort((left, right) => left.id.localeCompare(right.id));
    const { target: executionTarget, diagnostics: executionDiagnostics } =
      await resolveProjectExecution({
        analysisStatus: analysis.status,
        adapterType: analysis.adapterType,
        dbtVersion: analysis.projectRevision.dbtVersion,
        executionTarget: this.deps.executionTargetResolver.resolve(),
        executionConnectionBindingVerifier: this.deps.executionConnectionBindingVerifier,
        scope: input.scope,
        connectionCatalog: this.deps.connectionCatalog,
        connectionLookups,
        onVerifiedTarget: input.onVerifiedTarget,
      });
    const executable = analysis.status === 'valid' && executionDiagnostics.length === 0;

    return DbtProjectGraphProjectionSchema.parse({
      schemaVersion: 'dbt-project-graph-projection.v1',
      authorityBinding,
      freshness: analysis.status === 'valid' ? 'fresh' : analysis.status,
      projectRevision: analysis.projectRevision,
      analysisSha256: analysis.analysisSha256,
      ...(analysis.adapterType === undefined ? {} : { adapterType: analysis.adapterType }),
      ...(input.includeAnalysisFiles && analysis.analysisFiles
        ? { analysisFiles: projectAnalysisFiles(analysis) }
        : {}),
      nodes,
      edges,
      diagnostics: [...analysis.diagnostics, ...executionDiagnostics],
      ...(executionTarget === null ? {} : { executionTarget }),
      capabilities: {
        canPreview: executable,
        canRun: executable,
        codeOnlyResourceCount: nodes.filter((node) => node.visualEditability.status === 'code_only')
          .length,
      },
    });
  }
}
