/** Resolve the current PostgreSQL target and native dbt artifacts for file-owned models. */
import { CompileGraphDbtModelsRequestSchema } from '@dvt/contracts';

import type { DbtModelOutputTarget } from '../ports/dbtModelOutputTypes.js';
import type { IDbtProjectAnalyzerPort } from '../ports/dbtProjectAnalysis.js';
import type { WorkspaceStorageScope } from '../ports/workspaceFiles.js';

import type { CanvasAuthoringAuthorityPolicy } from './canvasAuthoringAuthorityPolicy.js';
import { hasPostgresSqlParameters } from './postgresSqlParameters.js';
import { parsePostgresTransformSqlStructure } from './postgresTransformSqlPolicy.js';
import type { ProjectDbtGraphFromFilesUseCase } from './projectDbtGraphFromFilesUseCase.js';

export async function compileDbtFileModels(
  deps: Readonly<{
    analyzer: IDbtProjectAnalyzerPort;
    authorityPolicy: Pick<CanvasAuthoringAuthorityPolicy, 'resolve'>;
    projectGraph: Pick<ProjectDbtGraphFromFilesUseCase, 'projectValidatedAnalysis'>;
  }>,
  scope: WorkspaceStorageScope,
  canvasId: string,
  selectors: readonly string[]
) {
  CompileGraphDbtModelsRequestSchema.parse({ canvasId, selectors });
  const binding = await deps.authorityPolicy.resolve({ ...scope, canvasId });
  if (binding.authority.kind !== 'dbt-project-files')
    throw new Error('File-model authority is unavailable.');
  const analysis = await deps.analyzer.analyze({
    scope,
    projectRoot: binding.authority.projectRoot,
    operation: {
      kind: 'compile',
      selectors: selectors.map((uniqueId) => uniqueId.slice('model.'.length)),
    },
  });
  let verifiedTarget: DbtModelOutputTarget | undefined;
  const projection = await deps.projectGraph.projectValidatedAnalysis(
    {
      scope,
      canvasId,
      onVerifiedTarget: (target) => {
        verifiedTarget = target;
      },
    },
    { scope, analysis }
  );
  const connection = projection.executionTarget?.connectionRef;
  if (!projection.capabilities.canPreview || connection?.provider !== 'postgres')
    throw new Error('A current PostgreSQL model publication is required.');
  if (analysis.status !== 'valid' || projection.freshness !== 'fresh')
    throw new Error('A current PostgreSQL model publication is required.');
  return { analysis, projection, connection, verifiedTarget };
}

export async function readCompiledDbtModel(
  analysis: Awaited<ReturnType<typeof compileDbtFileModels>>['analysis'],
  uniqueId: string
) {
  const sql = analysis.resources.find(
    (resource) => resource.uniqueId === uniqueId && resource.resourceType === 'model'
  )?.compiledSql;
  if (!sql?.trim()) throw new Error('Native dbt compilation did not return the selected model.');
  const parsed = await parsePostgresTransformSqlStructure(sql);
  if (parsed.status !== 'valid')
    throw new Error('A model producer must compile to one read-only SELECT.');
  if (hasPostgresSqlParameters(parsed.ast))
    throw new Error('A published dbt model cannot contain unbound SQL parameters.');
  return parsed;
}
