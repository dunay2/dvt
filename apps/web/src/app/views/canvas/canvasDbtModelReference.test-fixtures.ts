/** Accepted PostgreSQL file-model publication shared by canonical reference proofs. */
import {
  DbtProjectGraphProjectionSchema,
  DbtSelectedModelAnalysisSchema,
  DbtSelectedModelExecutionSqlSchema,
  type WorkspaceDbtModelReference,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

export const dbtModelProjection = DbtProjectGraphProjectionSchema.parse({
  schemaVersion: 'dbt-project-graph-projection.v1',
  adapterType: 'postgres',
  authorityBinding: {
    schemaVersion: 'canvas-authoring-authority-binding.v1',
    canvasId: 'file-owner',
    authority: { kind: 'dbt-project-files', projectRoot: '.' },
  },
  freshness: 'fresh',
  analysisSha256: 'a'.repeat(64),
  projectRevision: {
    projectRoot: '.',
    projectName: 'demo',
    dbtVersion: '1.10.0',
    contentSetSha256: 'b'.repeat(64),
    analyzedAt: '2026-11-04T00:00:00.000Z',
    analyzerVersion: 'native-dbt',
  },
  nodes: [
    {
      uniqueId: 'model.demo.clientes',
      name: 'clientes',
      resourceType: 'model',
      packageName: 'demo',
      originalFilePath: 'models/clientes.sql',
      columns: [{ name: 'client_id', dataType: 'text' }],
      tags: [],
      visualEditability: { status: 'code_only', reasons: ['file-authority'] },
    },
  ],
  edges: [],
  diagnostics: [],
  capabilities: { canPreview: true, canRun: true, codeOnlyResourceCount: 1 },
  executionTarget: {
    provider: 'temporal',
    adapter: 'postgres',
    targetName: 'default',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      provider: 'postgres',
      connectionId: 'warehouse',
    },
    resolutionSource: 'environment-default',
    credentialRef: 'env:DBT_PROFILES_DIR',
  },
});

export function observedModelReceipt(reference: WorkspaceDbtModelReference, postgresType = 'text') {
  const projectRevisionSha256 = dbtModelProjection.projectRevision.contentSetSha256;
  const analysisSha256 = 'f'.repeat(64);
  const sql = 'SELECT client_id FROM raw.client';
  return DbtSelectedModelExecutionSqlSchema.parse({
    schemaVersion: 'dbt-selected-model-execution-sql.v1',
    reference: {
      ...reference,
      relationId: 'compiled-relation',
      fields: reference.fields.map((field, ordinal) => ({
        ...field,
        fieldId: `compiled-${ordinal}`,
      })),
      observedOutput: {
        projectRevisionSha256,
        analysisSha256,
        fields: reference.fields.map(({ name }) => ({ name, postgresType })),
      },
    },
    projectRevisionSha256,
    analysisSha256,
    sqlSha256: sha256HexUtf8(sql),
    sql,
  });
}

export function observedModelAnalysis(reference: WorkspaceDbtModelReference) {
  const { projectRevision, analysisSha256, authorityBinding } = dbtModelProjection;
  return DbtSelectedModelAnalysisSchema.parse({
    schemaVersion: 'dbt-selected-model-analysis.v1',
    status: 'ready',
    authorityBinding: { ...authorityBinding, canvasId: reference.canvasId },
    projectRevision,
    analysisSha256,
    selectedAnalysisSha256: analysisSha256,
    capabilitySet: {
      adapterType: 'postgres',
      analyzerVersion: projectRevision.analyzerVersion,
      supportedRegionKinds: ['ref', 'source'],
      capabilitySetSha256: analysisSha256,
    },
    selectedUniqueId: reference.uniqueId,
    files: [],
    identities: [
      {
        uniqueId: reference.uniqueId,
        resourceType: 'model',
        name: 'clientes',
        packageName: 'demo',
        relationToSelection: 'selected',
      },
    ],
    dependencies: [],
    regions: [],
    diagnostics: [],
    executionSql: observedModelReceipt(reference),
  });
}
