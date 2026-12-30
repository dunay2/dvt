import {
  ConnectedSourceRefSchema,
  DvtTransformAuthoringAuthorityV1Schema,
  ModelSqlCompilationRequestSchema,
  ModelSqlCompilationResponseSchema,
  ModelSqlContextResponseSchema,
  TransformSqlProjectionResponseSchema,
  type DbtProjectGraphProjection,
  type ModelSqlCompilationResponse,
  type WorkspaceGraphDraftReadSuccess,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import type { Interception } from 'cypress/types/net-stubbing';

import { seedLiveSelectedClosureDraft } from '../liveCanvasDraftAuthoring';
import {
  buildAuthorizationHeaders,
  buildBearerAuth,
  buildDraftReadUrl,
} from '../liveProtectedRequest';
import { readLiveWorkspaceFile, resolveLiveWorkspaceSession } from '../liveProtectedRuntime';
import { assertModelDraftIsDurable } from '../modelPersistence';
import { replaceNativeEditorText } from '../nativeKeyboard';
import { openWorkbenchModel, openWorkbenchProperties } from '../relationalWorkbench/navigation';

import { MIXED_MODEL_ID, prepareMixedFileModelDraft } from './mixedModelDraft';
import { CANVAS_ID, PROJECT_ROOT, PROJECT_FILES, visitProjectCanvas } from './project';

type MixedModelEvidence = Readonly<{
  compiledAnalysisSha256: DbtProjectGraphProjection['analysisSha256'];
  draftRevision: string;
  semanticPlanSha256: string;
  sourceRef: ReturnType<typeof ConnectedSourceRefSchema.parse>;
  projection: DbtProjectGraphProjection;
  persistedDraftRecord: WorkspaceGraphDraftReadSuccess['record'];
}>;

export function readMixedDraft(): Cypress.Chainable<
  Cypress.Response<WorkspaceGraphDraftReadSuccess>
> {
  return cy.request<WorkspaceGraphDraftReadSuccess>({
    method: 'GET',
    url: buildDraftReadUrl(resolveLiveWorkspaceSession()),
    headers: buildAuthorizationHeaders(),
    auth: buildBearerAuth(),
  });
}

export function seedMixedModel(): Cypress.Chainable<MixedModelEvidence> {
  return prepareMixedFileModelDraft().then(({ projection, draft, compiledAnalysisSha256 }) => {
    const model = draft.nodes.find((node) => node.id === MIXED_MODEL_ID)!;
    const semanticPlanSha256 = DvtTransformAuthoringAuthorityV1Schema.parse(
      model.metadata?.transformAuthoring
    ).semanticDocument.semanticPlan.sha256;
    const sourceRef = ConnectedSourceRefSchema.parse(
      draft.nodes.find((node) => node.id === 'source-1')?.metadata?.connectedSourceRef
    );
    return seedLiveSelectedClosureDraft({ draft }).then((draftRevision) =>
      readMixedDraft().then(({ status, body }) => {
        expect(status).to.equal(200);
        expect(body.record.revision).to.equal(draftRevision);
        return {
          projection,
          compiledAnalysisSha256,
          draftRevision,
          semanticPlanSha256,
          sourceRef,
          persistedDraftRecord: body.record,
        };
      })
    );
  });
}

function readSqlProjection(
  semanticPlanSha256: string
): Cypress.Chainable<ReturnType<typeof TransformSqlProjectionResponseSchema.parse>> {
  return cy.wait('@mixedModelSql', { timeout: 60_000 }).then(({ request, response }) => {
    expect(response?.statusCode).to.equal(200);
    expect(Object.fromEntries(new URL(request.url).searchParams)).to.deep.equal({
      ...resolveLiveWorkspaceSession(),
      semanticPlanSha256,
      presentation: 'readable',
    });
    return TransformSqlProjectionResponseSchema.parse(response?.body);
  });
}

type ExpectedOrdersFile = Readonly<{ contents: string; visibleSql: string }>;
const initialOrders: ExpectedOrdersFile = {
  contents: PROJECT_FILES[`${PROJECT_ROOT}/models/orders.sql`]!,
  visibleSql: 'customer-1',
};

function assertCompiledModel(
  sql: ReturnType<typeof TransformSqlProjectionResponseSchema.parse>,
  {
    draftRevision,
    semanticPlanSha256,
    sourceRef,
    projection,
    compiledAnalysisSha256,
  }: MixedModelEvidence,
  expected: ExpectedOrdersFile
): void {
  expect(sql.presentation, 'explicit readable presentation envelope').not.to.be.undefined;
  expect(sql).to.include({
    canvasId: 'main-canvas',
    transformNodeId: MIXED_MODEL_ID,
    draftRevision,
    semanticPlanSha256,
  });
  expect(sql.provenance.sourceRefs).to.deep.equal([sourceRef]);
  expect(sql.provenance.modelRefs).to.have.length(1);
  const { analysisSha256, ...modelIdentity } = sql.provenance.modelRefs![0]!;
  expect(modelIdentity).to.deep.equal({
    canvasId: CANVAS_ID,
    uniqueId: 'model.analytics.orders',
    contentSetSha256: projection.projectRevision.contentSetSha256,
  });
  expect(analysisSha256, 'the same authorized compilation').to.equal(compiledAnalysisSha256);
  // Native compilation includes compiled SQL in the analysis identity; parse is a different phase.
  expect(
    analysisSha256,
    'compiled analysis differs from the parse-only resource snapshot'
  ).not.to.equal(projection.analysisSha256);
  expect(sql.sql)
    .to.match(/\bjoin\b/i)
    .and.contain(expected.visibleSql);
  expect(sql.sql)
    .to.match(/raw"?\."?orders/)
    .and.match(/public"?\."?source_1/);
}

function assertDisplayedSql(expected: ExpectedOrdersFile): void {
  cy.get('[data-slot="canvas-node-workbench-code-content"] .view-lines .view-line', {
    timeout: 20_000,
  })
    .should('contain.text', expected.visibleSql)
    .and(($lines) => {
      // Monaco stores each display line separately; concatenation would turn "i0" + "JOIN" into "i0JOIN".
      const displayedSql = $lines
        .toArray()
        .map((line) => line.textContent ?? '')
        .join('\n');
      expect(displayedSql, 'Monaco displays the protected SQL projection').to.match(/\bjoin\b/i);
    });
}

export function inspectMixedModel(evidence: MixedModelEvidence, expected = initialOrders): void {
  const fileWrites: string[] = [];
  const rowReads: string[] = [];
  cy.intercept(
    'GET',
    `**/workspace/graph/canvases/main-canvas/transforms/${MIXED_MODEL_ID}/sql?*`
  ).as('mixedModelSql');
  cy.intercept('POST', '**/workspace/files/**', (request) => {
    fileWrites.push(request.url);
  });
  cy.intercept('GET', '**/workspace/graph/**/data-sample?*', (request) => {
    rowReads.push(request.url);
  });
  cy.viewport(1500, 900);
  visitProjectCanvas('/canvas');
  openWorkbenchProperties(MIXED_MODEL_ID);
  cy.get('[data-slot="canvas-node-workbench-tab-code"]').click();
  cy.get('[data-slot="dvt-transform-output-view-selector"]').select('postgres-sql');
  readSqlProjection(evidence.semanticPlanSha256).then((original) => {
    assertCompiledModel(original, evidence, expected);
    assertDisplayedSql(expected);
    cy.get('[data-slot="dvt-transform-output-view-selector"]').select('substrait');
    cy.get('[data-slot="dvt-transform-output-view-selector"]').select('postgres-sql');
    readSqlProjection(evidence.semanticPlanSha256).should('deep.equal', original);
  });
  cy.then(() => {
    expect(fileWrites, 'inspection does not write project artifacts').to.deep.equal([]);
    expect(rowReads, 'SQL inspection does not execute row Preview').to.deep.equal([]);
  });
  readMixedDraft().then((response) => {
    expect(response.status).to.equal(200);
    expect(
      response.body.record,
      'inspection preserves the exact saved draft and revision'
    ).to.deep.equal(evidence.persistedDraftRecord);
  });
  readLiveWorkspaceFile(`${PROJECT_ROOT}/models/orders.sql`).then((response) => {
    expect(response.body).to.have.property('content', expected.contents);
  });
}

export const sqlPanel = '[data-slot="canvas-model-sql"]';

export function generateMixedModel(
  expectedSql?: string
): Cypress.Chainable<Extract<ModelSqlCompilationResponse, { status: 'valid' }>> {
  cy.contains(`${sqlPanel} button`, 'Generate Model').should('be.enabled').click();
  return cy.wait('@compileMixedModel', { timeout: 60_000 }).then(({ request, response }) => {
    const submitted = ModelSqlCompilationRequestSchema.parse(request.body);
    if (expectedSql !== undefined)
      expect(submitted.sql.replaceAll('\r\n', '\n')).to.equal(expectedSql.replaceAll('\r\n', '\n'));
    expect(response?.statusCode).to.equal(200);
    const result = ModelSqlCompilationResponseSchema.parse(response?.body);
    expect(result.sqlSha256).to.equal(sha256HexUtf8(submitted.sql));
    if (result.status !== 'valid') throw new Error(JSON.stringify(result.diagnostics));
    cy.get(sqlPanel).find('[role="alert"]').should('not.exist');
    return cy.wrap(result, { log: false });
  });
}

export function waitForEditedSqlContext(semanticSha: string): void {
  cy.get<Interception[]>('@mixedSqlContext.all', { timeout: 60_000 }).should((requests) => {
    const refreshed = requests.some(({ response }) => {
      const context = ModelSqlContextResponseSchema.safeParse(response?.body);
      return context.success && context.data.semanticPlanSha256 === semanticSha;
    });
    expect(refreshed, 'SQL context for the applied semantic revision').to.equal(true);
  });
}

export function observeMixedModelSql(): void {
  const target = `**/workspace/graph/canvases/main-canvas/transforms/${MIXED_MODEL_ID}`;
  cy.intercept('GET', `${target}/sql-context?*`).as('mixedSqlContext');
  cy.intercept({ method: 'POST', pathname: `${target}/sql-compilation` }).as('compileMixedModel');
}

export function openMixedModelSql(): Cypress.Chainable<string> {
  cy.get('[data-slot="canvas-model-toolbar"] button[aria-label="Open Model SQL"]').click();
  return cy.wait('@mixedSqlContext', { timeout: 60_000 }).then(({ response }) => {
    const context = ModelSqlContextResponseSchema.parse(response?.body);
    const seed = context.sql;
    if (seed == null) throw new Error(JSON.stringify(context.diagnostics));
    expect(seed).to.match(/\bJOIN\b/i);
    return seed;
  });
}

export function regenerateMixedModel(evidence: MixedModelEvidence): void {
  visitProjectCanvas('/canvas');
  openWorkbenchModel(MIXED_MODEL_ID);
  observeMixedModelSql();
  openMixedModelSql().then((seed) => regenerateMixedModelSql(evidence, seed));
}

function regenerateMixedModelSql(evidence: MixedModelEvidence, seed: string): void {
  generateMixedModel().then((result) => {
    const saved = evidence.persistedDraftRecord.draft.nodes.find(
      (node) => node.id === MIXED_MODEL_ID
    );
    const authority = DvtTransformAuthoringAuthorityV1Schema.parse(
      saved?.metadata?.transformAuthoring
    );
    expect(result.semanticDocument).to.deep.equal(authority.semanticDocument);
    expect(result.inputAdditions).to.deep.equal([]);
  });
  cy.contains(`${sqlPanel} button`, 'Generate Model').should('be.enabled');
  assertModelDraftIsDurable();
  readMixedDraft().its('body.record').should('deep.equal', evidence.persistedDraftRecord);

  replaceNativeEditorText(
    `${sqlPanel} .monaco-editor`,
    `${seed.trimEnd().replace(/;$/, '')}\nLIMIT 1`
  );
  generateMixedModel().then(({ semanticDocument }) => {
    const editedSha = semanticDocument.semanticPlan.sha256;
    expect(editedSha).not.to.equal(evidence.semanticPlanSha256);
    waitForEditedSqlContext(editedSha);
  });
  cy.contains(`${sqlPanel} button`, 'Generate Model').should('be.enabled');
  assertModelDraftIsDurable();
  readMixedDraft().its('body.record.revision').should('not.equal', evidence.draftRevision);
}
