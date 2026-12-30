/** Prepare the scoped Model SQL authoring transport and semantic proposal for its browser journey. */
import {
  allocateDvtFieldId,
  ConnectedSourceRefSchema,
  ModelSqlCompilationRequestSchema,
  ModelSqlCompilationResponseSchema,
  ModelSqlContextResponseSchema,
  TransformSqlDraftDataSampleRequestSchema,
  TransformSqlDraftDataSampleResponseSchema,
  TRANSFORM_DATA_SAMPLE_CONTRACT_VERSION,
  WorkspaceGraphDraftSaveRequestSchema,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import { deriveSubstraitSchemas, type SubstraitDocument } from '@dvt/substrait-analysis';

import { projectAuthoringNodeToCanonical } from '../../src/app/services/workspace/workspaceGraphDraftProjection';
import { createDvtSubstraitProjectionDraft } from '../../src/app/views/canvas/canvasDvtSubstraitProjection';
import { encodeDvtSubstraitSemanticDocument } from '../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import {
  applyDvtSubstraitSemanticDocument,
  readDvtTransformAuthoringAuthority,
} from '../../src/app/views/canvas/canvasDvtTransformAuthoringAuthority';

import { stubStatefulCanvasDraftAuthoring } from './canvasDraftAuthoring';
import { getE2eApiCalls, stubE2eApi, stubE2eJsonApi } from './e2eApiStub';
import { sourceForDocument, compileJourneyModelSql } from './modelSqlProjection';
import { E2E_PROJECT_WORKSPACE, stubShellBootstrapApis } from './workspaceSession';

type ModelSqlScenario = Readonly<{
  model: WorkspaceGraphAuthoringNode;
  source: WorkspaceGraphAuthoringNode;
  sourceRef: ReturnType<typeof ConnectedSourceRefSchema.parse>;
  semantic: SubstraitDocument;
  target: { canvasId: string; transformNodeId: string };
  prefix: string;
}>;

export function stubModelSqlAuthoring(
  regenerate = false,
  preview?: Parameters<typeof stubE2eApi>[2],
  additionalScopes: string[] = []
): Readonly<{
  model: WorkspaceGraphAuthoringNode;
  prefix: string;
}> {
  const scenario = prepareModelSqlJourney(regenerate, additionalScopes);
  stubModelSqlContext(scenario);
  stubModelSqlCompilation(scenario, regenerate);
  if (preview == null) stubModelSqlPreview(scenario);
  else stubE2eApi('POST', `${scenario.prefix}/data-sample`, preview);
  return { model: scenario.model, prefix: scenario.prefix };
}

function prepareModelSqlJourney(regenerate: boolean, additionalScopes: string[]): ModelSqlScenario {
  stubShellBootstrapApis({
    scopes: ['workspace:graph-draft:view', 'workspace:graph-draft:save', ...additionalScopes],
  });
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE],
  });
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: { dvt: { available: true } },
  });
  const draft = stubStatefulCanvasDraftAuthoring({ projectionModel: true });
  const source = draft.nodes.find((node) => node.id === 'source-customers')!;
  const model = draft.nodes.find((node) => node.id === 'transform-customers')!;
  model.metadata = {};
  const sourceRef = ConnectedSourceRefSchema.parse(source.metadata!.connectedSourceRef);
  const semantic = createDvtSubstraitProjectionDraft({
    source: {
      nodeId: source.id,
      schema: 'public',
      table: 'customers',
      sourceRef,
      fields: ['name', 'email', 'country'].map((name) => ({ name, dataType: 'string' })),
    },
    targetNodeId: model.id,
    outputs: [{ fieldId: allocateDvtFieldId(), name: 'country', sourceFieldName: 'country' }],
  });
  if (regenerate) {
    const canonical = projectAuthoringNodeToCanonical(model);
    if (canonical == null) throw new Error('Expected a native Model fixture.');
    model.metadata = applyDvtSubstraitSemanticDocument(
      canonical,
      encodeDvtSubstraitSemanticDocument(
        compileJourneyModelSql(readJourneySemanticEnvelope(model), sourceRef).document
      )
    ).metadata;
  }
  const canvasId = draft.canvas.id;
  if (canvasId == null) throw new Error('Expected the saved Canvas identity.');
  const target = { canvasId, transformNodeId: model.id };
  const prefix = `/workspace/graph/canvases/${target.canvasId}/transforms/${target.transformNodeId}`;
  return { model, source, sourceRef, semantic, target, prefix };
}

function stubModelSqlContext({ model, source, sourceRef, target, prefix }: ModelSqlScenario): void {
  stubE2eApi('GET', `${prefix}/sql-context`, () => {
    const document = readJourneySemanticEnvelope(model);
    const semanticSha = document?.semanticPlan.sha256 ?? null;
    return {
      body: ModelSqlContextResponseSchema.parse({
        schemaVersion: 'canvas-model-sql-context.v1',
        ...target,
        draftRevision: semanticSha == null ? 'sql-context-r1' : `sql-context-${semanticSha}`,
        contextSha256: sha256HexUtf8(JSON.stringify([semanticSha, sourceRef])),
        semanticPlanSha256: semanticSha,
        connectionRef: sourceRef.connectionRef,
        sql: document == null ? null : sourceForDocument(document),
        inputs: [
          {
            nodeId: source.id,
            name: source.name,
            sqlName: 'customers',
            columns: ['name', 'email', 'country'].map((name) => ({
              id: name,
              name,
              dataType: 'string',
              nullable: true,
            })),
          },
        ],
        diagnostics: [],
      }),
    };
  });
}

function stubModelSqlCompilation(
  { model, source, sourceRef, semantic, target, prefix }: ModelSqlScenario,
  regenerate: boolean
): void {
  stubE2eApi('POST', `${prefix}/sql-compilation`, ({ body }) => {
    const input = ModelSqlCompilationRequestSchema.parse(body);
    const { document, inputAdditions } = regenerate
      ? compileJourneyModelSql(readJourneySemanticEnvelope(model), sourceRef, input.sql)
      : { document: semantic, inputAdditions: [{ nodeId: source.id, columnId: 'country' }] };
    const compiled = deriveSubstraitSchemas(document);
    const field = compiled.index.relations.get(compiled.index.rootId)!.fields[0]!;
    return {
      body: ModelSqlCompilationResponseSchema.parse({
        schemaVersion: 'canvas-model-sql-compilation.v1',
        ...target,
        draftRevision: input.draftRevision,
        contextSha256: input.contextSha256,
        sqlSha256: sha256HexUtf8(input.sql),
        status: 'valid',
        normalizedSql: input.sql,
        semanticDocument: encodeDvtSubstraitSemanticDocument(document),
        columns: [
          { id: field.fieldId, name: field.displayName, dataType: 'string', nullable: true },
        ],
        inputAdditions,
        diagnostics: [],
      }),
    };
  });
}

function stubModelSqlPreview({ sourceRef, semantic, target, prefix }: ModelSqlScenario): void {
  stubE2eApi('POST', `${prefix}/data-sample`, ({ body }) => {
    const input = TransformSqlDraftDataSampleRequestSchema.parse(body);
    return {
      body: TransformSqlDraftDataSampleResponseSchema.parse({
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        contextSha256: input.contextSha256,
        sqlSha256: sha256HexUtf8(input.sql),
        sample: {
          contractVersion: TRANSFORM_DATA_SAMPLE_CONTRACT_VERSION,
          ...target,
          draftRevision: input.draftRevision,
          semanticPlanSha256: encodeDvtSubstraitSemanticDocument(semantic).semanticPlan.sha256,
          limit: input.limit,
          columns: [{ name: 'country', type: 'text', nullable: true }],
          rows: [{ values: ['SQL_ROW_3944'] }],
          truncated: false,
          provenance: {
            mode: 'live',
            sourceRefs: [sourceRef],
            queriedAt: '2026-11-17T00:00:00.000Z',
            navigation: 'bounded-first-page',
            limit: input.limit,
          },
        },
      }),
    };
  });
}

function readJourneySemanticEnvelope(
  model: WorkspaceGraphAuthoringNode
): ReturnType<typeof encodeDvtSubstraitSemanticDocument> | undefined {
  const saved = getE2eApiCalls('/workspace/graph/draft', 'PUT').at(-1);
  const authoringNode =
    saved == null
      ? model
      : WorkspaceGraphDraftSaveRequestSchema.parse(saved.body).draft.nodes.find(
          (candidate) => candidate.id === model.id
        );
  if (authoringNode == null) return undefined;
  const node = projectAuthoringNodeToCanonical(authoringNode);
  return node == null ? undefined : readDvtTransformAuthoringAuthority(node)?.semanticDocument;
}
