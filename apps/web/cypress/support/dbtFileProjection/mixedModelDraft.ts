/** Prepare a native mixed JOIN with the output observed for the selected file revision. */
import {
  DbtProjectGraphProjectionSchema,
  DbtSelectedModelAnalysisSchema,
  type DbtProjectGraphProjection,
  type DbtSelectedModelExecutionSql,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

import { projectWorkspaceGraphAuthoringDraftSemanticGraph } from '../../../src/app/services/workspace/workspaceGraphDraftProjection';
import type { CanonicalEdge, CanonicalNode } from '../../../src/app/types/canonical';
import { bindCanvasDbtOutput } from '../../../src/app/views/canvas/canvasDbtModelOutputBinding';
import { createCanvasDbtModelDefinition } from '../../../src/app/views/canvas/canvasDbtModelReference';
import { projectCanonicalNodeToAuthoringNode } from '../../../src/app/views/canvas/canvasDraftAuthoring';
import { resolveCanvasDvtCompositionInputs } from '../../../src/app/views/canvas/canvasDvtCompositionInputCatalog';
import { applyDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtTransformAuthoringAuthority';
import { configureCanvasStagedComposition } from '../../../src/app/views/canvas/canvasStagedCompositionConfiguration';
import { createPendingSourceOccurrence } from '../../../src/app/views/canvas/relational-source-occurrence/pendingSourceOccurrence';
import { buildCanvasAuthoringDraft } from '../canvasDrafts/buildCanvasAuthoringDraft';
import { buildScenarioDraft } from '../canvasDrafts/scenario';
import { requestLiveDbtProjectGraph } from '../dbtProjectLive';
import {
  buildAuthorizationHeaders,
  buildBearerAuth,
  readRequiredEnv,
} from '../liveProtectedRequest';
import { resolveLiveWorkspaceSession } from '../liveProtectedRuntime';
import { livePostgresDatabaseName } from '../liveWarehouseSourceImport';

import { CANVAS_ID, PROJECT_ROOT } from './project';

export const MIXED_MODEL_ID = 'mixed-file-model-transform';

/** Build real canonical JOIN semantics from a current file publication and the LIVE source fixture. */
function buildMixedFileModelDraft(producer: CanonicalNode): WorkspaceGraphAuthoringDraft {
  const seed = buildCanvasAuthoringDraft({
    authoringGenerated: true,
    terminalTransformPreview: true,
    sourceDatabaseName: livePostgresDatabaseName(),
  });
  const source = projectWorkspaceGraphAuthoringDraftSemanticGraph(seed).canonicalNodes.find(
    (node) => node.id === 'source-1'
  )!;
  const model: CanonicalNode = {
    id: MIXED_MODEL_ID,
    name: 'Mixed file model',
    pluginId: 'dvt',
    kind: 'dvt:transform',
    role: 'transform',
    status: 'idle',
    tags: ['authoring'],
    metadata: {},
  };
  const edges: CanonicalEdge[] = [source, producer].map((input) => ({
    id: `${input.id}-mixed-model`,
    sourceId: input.id,
    targetId: model.id,
    relation: 'lineage',
  }));
  const inputs = resolveCanvasDvtCompositionInputs({
    nodes: [source, producer, model],
    edges,
    targetNodeId: model.id,
  });
  expect(inputs, 'one physical source and one current file publication').to.have.length(2);
  const sources = inputs.map(createPendingSourceOccurrence);
  const configured = configureCanvasStagedComposition(
    {
      id: 'mixed-inner-join',
      operation: 'inner_join',
      inputs: sources.map((input) => input.read.binding.relationId),
    },
    inputs,
    sources,
    []
  );
  if (configured.semanticDocument == null) throw new Error('The real mixed JOIN was not admitted.');
  const configuredModel = applyDvtSubstraitSemanticDocument(model, configured.semanticDocument);
  return buildScenarioDraft({
    canvas: seed.canvas,
    nodes: [source, producer, configuredModel].map(projectCanonicalNodeToAuthoringNode),
    edges,
    nodePositions: {
      [source.id]: { x: 50, y: 70 },
      [producer.id]: { x: 50, y: 300 },
      [model.id]: { x: 500, y: 170 },
    },
  });
}

function requestLiveDbtModelOutput(
  projection: DbtProjectGraphProjection,
  selectedUniqueId: string
): Cypress.Chainable<DbtSelectedModelExecutionSql> {
  const { authority, canvasId } = projection.authorityBinding;
  if (authority.kind !== 'dbt-project-files') throw new Error('Expected file project authority.');
  const expectedProjectRevision = projection.projectRevision.contentSetSha256;
  const query = new URLSearchParams({
    ...resolveLiveWorkspaceSession(),
    canvasId,
    projectRoot: authority.projectRoot,
    selectedUniqueId,
    expectedProjectRevision,
    includeExecutableSql: '1',
  });
  return cy
    .request<unknown>({
      method: 'GET',
      url: `${readRequiredEnv('apiBaseUrl')}/workspace/dbt/analysis/selected-model?${query}`,
      // A fresh project parse and a native compile share one protected request.
      timeout: 90_000,
      headers: buildAuthorizationHeaders(),
      auth: buildBearerAuth(),
    })
    .then(({ status, body }) => {
      expect(status).to.equal(200);
      const analysis = DbtSelectedModelAnalysisSchema.parse(body);
      expect(analysis.selectedUniqueId).to.equal(selectedUniqueId);
      expect(analysis.authorityBinding).to.deep.include({ canvasId, authority });
      const receipt = analysis.executionSql;
      if (receipt == null) throw new Error('Expected the authorized compiled Model output.');
      expect(receipt.projectRevisionSha256).to.equal(expectedProjectRevision);
      expect(receipt.sqlSha256).to.equal(sha256HexUtf8(receipt.sql));
      return receipt;
    });
}

export function prepareMixedFileModelDraft(): Cypress.Chainable<{
  projection: DbtProjectGraphProjection;
  draft: WorkspaceGraphAuthoringDraft;
  compiledAnalysisSha256: DbtProjectGraphProjection['analysisSha256'];
}> {
  return requestLiveDbtProjectGraph(PROJECT_ROOT, CANVAS_ID).then(({ status, body }) => {
    expect(status).to.equal(200);
    const projection = DbtProjectGraphProjectionSchema.parse(body);
    const selectedUniqueId = 'model.analytics.orders';
    const definition = createCanvasDbtModelDefinition(projection, selectedUniqueId);
    return requestLiveDbtModelOutput(projection, selectedUniqueId).then((receipt) => ({
      projection,
      draft: buildMixedFileModelDraft(bindCanvasDbtOutput(definition, receipt)),
      compiledAnalysisSha256: receipt.analysisSha256,
    }));
  });
}
