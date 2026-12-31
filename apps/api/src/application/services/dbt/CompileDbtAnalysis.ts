/** Compile a single, saved SQL analysis without admitting a plan or publishing a relation. */
import { isDeepStrictEqual } from 'node:util';

import {
  CompiledDbtAnalysisSchema,
  type CompiledDbtAnalysis,
  type DbtCompileAnalysisRequest,
  type DbtProjectGraphProjection,
} from '@dvt/contracts';

import type {
  DbtNativeAnalysisFile,
  DbtProjectAnalysis,
  IDbtProjectAnalyzerPort,
} from '../../ports/dbtProjectAnalysis.js';
import type { WorkspaceStorageScope } from '../../ports/workspaceFiles.js';
import type { ProjectDbtGraphFromFilesUseCase } from '../projectDbtGraphFromFilesUseCase.js';

import { exactDbtAnalysisSelector } from './dbtCompiledStepSelectors.js';

export class DbtAnalysisCompilationError extends Error {
  constructor(public readonly reason: 'stale' | 'unavailable' | 'invalid') {
    super('dbt analysis ' + reason);
  }
}

type Input = Readonly<{ scope: WorkspaceStorageScope; request: DbtCompileAnalysisRequest }>;
type Deps = Readonly<{
  projectGraph: Pick<
    ProjectDbtGraphFromFilesUseCase,
    'resolveProject' | 'projectValidatedAnalysis'
  >;
  analyzer: IDbtProjectAnalyzerPort;
}>;

function current(value: unknown): asserts value {
  if (!value) throw new DbtAnalysisCompilationError('stale');
}

function requireTarget(graph: DbtProjectGraphProjection, request: DbtCompileAnalysisRequest) {
  const { authority, canvasId } = graph.authorityBinding;
  current(authority.kind === 'dbt-project-files' && authority.projectRoot === request.projectRoot);
  current(canvasId === request.canvasId && graph.freshness === 'fresh');
  current(graph.projectRevision.contentSetSha256 === request.contentSetSha256);
  const target = graph.executionTarget;
  if (!graph.capabilities.canPreview || !target)
    throw new DbtAnalysisCompilationError('unavailable');
  current(
    target.targetName === request.targetName &&
      target.connectionRef.connectionId === request.connectionId
  );
  return target;
}

function savedFile(analysis: DbtProjectAnalysis, request: DbtCompileAnalysisRequest) {
  current(analysis.status === 'valid');
  const revision = analysis.projectRevision;
  current(
    revision.projectRoot === request.projectRoot &&
      revision.contentSetSha256 === request.contentSetSha256
  );
  const evidence = analysis.semanticEvidence.files.filter(
    (file) => file.path === request.originalFilePath
  );
  current(evidence.length === 1 && evidence[0]?.revisionSha256 === request.fileSha256);
  const peers = analysis.analysisFiles ?? [];
  const matches = peers.filter((file) => file.uniqueId === request.uniqueId);
  const file = matches[0];
  current(file && matches.length === 1);
  current(
    file.originalFilePath === request.originalFilePath && file.packageName === revision.projectName
  );
  const selector = exactDbtAnalysisSelector(file, peers);
  current(selector);
  return { file, selector };
}

function verifiedSql(
  analysis: DbtProjectAnalysis,
  request: DbtCompileAnalysisRequest,
  source: Readonly<{ file: DbtNativeAnalysisFile; selector: string }>
): string {
  const selected = savedFile(analysis, request);
  current(selected.selector === source.selector);
  current(isDeepStrictEqual(selected.file.dependencyUniqueIds, source.file.dependencyUniqueIds));
  current(
    !analysis.analysisFiles?.some(
      (file) => file.uniqueId !== request.uniqueId && file.compiledSql !== undefined
    )
  );
  const sql = selected.file.compiledSql;
  if (!sql?.trim()) throw new DbtAnalysisCompilationError('invalid');
  return sql;
}

export class CompileDbtAnalysis {
  constructor(private readonly deps: Deps) {}
  public async execute({ scope, request }: Input): Promise<CompiledDbtAnalysis> {
    const input = { scope, canvasId: request.canvasId };
    const { projection, analysis } = await this.deps.projectGraph.resolveProject(input);
    const target = requireTarget(projection, request);
    current(
      projection.analysisSha256 === request.analysisSha256 &&
        analysis.analysisSha256 === request.analysisSha256
    );
    const selected = savedFile(analysis, request);
    const compiled = await this.deps.analyzer.analyze({
      scope,
      projectRoot: analysis.projectRevision.projectRoot,
      expectedContentSetSha256: request.contentSetSha256,
      operation: { kind: 'compile', targetName: target.targetName, selectors: [selected.selector] },
    });
    if (compiled.status !== 'valid') throw new DbtAnalysisCompilationError(compiled.status);
    const compiledSql = verifiedSql(compiled, request, selected);
    const after = await this.deps.projectGraph.projectValidatedAnalysis(input, {
      scope,
      analysis: compiled,
    });
    const checked = requireTarget(after, request);
    current(checked.adapter === target.adapter && checked.credentialRef === target.credentialRef);
    const result = CompiledDbtAnalysisSchema.safeParse({
      schemaVersion: 'dbt-compiled-analysis.v1',
      request,
      compiledSql,
      dependencyUniqueIds: selected.file.dependencyUniqueIds,
    });
    if (!result.success) throw new DbtAnalysisCompilationError('invalid');
    return result.data;
  }
}
