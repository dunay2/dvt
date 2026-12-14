/** Exercise the shared row reader on file cards and their references in a native Canvas. */
import { DbtSelectedModelAnalysisSchema, type DbtProjectGraphProjection } from '@dvt/contracts';

import { createCanvasDbtModelDefinition } from '../../../src/app/views/canvas/canvasDbtModelReference';
import { projectCanonicalNodeToAuthoringNode } from '../../../src/app/views/canvas/canvasDraftAuthoring';
import { buildCanvasAuthoringDraft } from '../canvasDrafts/buildCanvasAuthoringDraft';
import { buildScenarioDraft } from '../canvasDrafts/scenario';
import { getVisibleCanvasNode } from '../canvasExecutionSelection';
import { seedLiveSelectedClosureDraft } from '../liveCanvasDraftAuthoring';
import { buildBearerAuth, readRequiredEnv } from '../liveProtectedRequest';
import { visitWithLiveWorkspaceSession } from '../liveProtectedRuntime';

import type { ObservedRequest } from './observedRun';

type RowRead = { revision: string; queriedAt: string; url: string };

export function showDbtCard(nodeId: string): void {
  cy.viewport(2100, 1250);
  cy.get(`.react-flow__node[data-id="${nodeId}"]`, { timeout: 60000 }).should('exist');
  cy.get('.react-flow__controls-fitview').click();
  cy.get('.react-flow__controls-zoomin').click();
  cy.get('[data-testid="canvas-viewport"]:visible').should('not.have.attr', 'data-overview');
}

function openRows(nodeId: string): void {
  cy.intercept({
    method: 'GET',
    pathname: '/workspace/dbt/analysis/selected-model',
    query: { previewLimit: '20' },
  }).as('dbtOrderRows');
  showDbtCard(nodeId);
  getVisibleCanvasNode(nodeId)
    .find('[data-slot="canvas-node-execute"]')
    .should('be.enabled')
    .focus();
  cy.press(Cypress.Keyboard.Keys.SPACE);
}

function readOrderSample(canvasId: string, model: string): Cypress.Chainable<RowRead> {
  return cy.wait('@dbtOrderRows', { responseTimeout: 90000 }).then(({ request, response }) => {
    const params = new URL(request.url).searchParams;
    expect(params.get('canvasId')).to.equal(canvasId);
    expect(params.get('selectedUniqueId')).to.equal(model);
    expect(response?.statusCode).to.equal(200);
    const analysis = DbtSelectedModelAnalysisSchema.parse(response?.body);
    expect(analysis.authorityBinding.canvasId).to.equal(canvasId);
    expect(analysis.selectedUniqueId).to.equal(model);
    const { projectRevision, preview } = analysis;
    if (!preview) throw new Error('Missing live dbt preview');
    expect(preview).to.deep.include({ limit: 20, truncated: false });
    expect(preview.rows).to.have.length(3);
    const read: RowRead = {
      revision: projectRevision.contentSetSha256,
      queriedAt: preview.provenance.queriedAt,
      url: request.url,
    };
    return read;
  });
}

function expectOrderGrid(): void {
  cy.get('[data-slot="bottom-operational-drawer-data"]')
    .should('contain.text', 'customer')
    .and('contain.text', 'Ada');
}

function rejectMismatchedRevision(read: RowRead): void {
  const request = new URL(read.url);
  const mismatch = read.revision.startsWith('a') ? 'b' : 'a';
  request.searchParams.set('expectedProjectRevision', mismatch + read.revision.slice(1));
  cy.request({
    method: 'GET',
    url: `${readRequiredEnv('apiBaseUrl')}${request.pathname}?${request.searchParams}`,
    auth: buildBearerAuth(),
    log: false,
    failOnStatusCode: false,
    timeout: 90000,
  }).then(({ status, body }) => {
    expect(status).to.equal(409);
    expect(body.error.reason).to.equal('stale_context');
    expect(body).not.to.have.property('preview');
  });
}

export function previewDbtOrders(
  canvasId: string,
  model: string,
  requests: ObservedRequest[]
): void {
  openRows(model);
  readOrderSample(canvasId, model).then((first) => {
    expect(new URL(first.url).searchParams.get('expectedProjectRevision')).to.equal(first.revision);
    expectOrderGrid();
    cy.get('[data-slot="data-sample-refresh"]').should('be.enabled').click();
    readOrderSample(canvasId, model).then((second) => {
      expect(second.revision).to.equal(first.revision);
      expect(second.queriedAt).not.to.equal(first.queriedAt);
      rejectMismatchedRevision(first);
    });
  });
  cy.then(() => {
    const commands = requests.filter(
      (r) => r.method === 'POST' && /\/(plans\/preview|runs)(\?|$)/u.test(r.url)
    );
    expect(commands).to.have.length(0);
  });
}

export function previewOrderReference(projection: DbtProjectGraphProjection, model: string): void {
  const reference = createCanvasDbtModelDefinition(projection, model);
  const { canvas } = buildCanvasAuthoringDraft({ emptyCanvas: true });
  const draft = buildScenarioDraft({
    canvas,
    nodes: [projectCanonicalNodeToAuthoringNode(reference)],
    edges: [],
    nodePositions: { [reference.id]: { x: 100, y: 100 } },
  });
  seedLiveSelectedClosureDraft({ draft });
  visitWithLiveWorkspaceSession('/canvas');
  openRows(reference.id);
  readOrderSample(projection.authorityBinding.canvasId, model).then((read) => {
    expect(read.revision).to.equal(projection.projectRevision.contentSetSha256);
    expectOrderGrid();
  });
}
