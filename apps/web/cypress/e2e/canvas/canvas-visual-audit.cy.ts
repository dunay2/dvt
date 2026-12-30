/** Browser proof for overview output controls and recovery from a scoped Preview warning. */
import { DVT_REJECTIONS, parsePlanPreviewRejectedOutcome } from '@dvt/contracts';

import {
  clickPreviewExecutionPlan,
  selectCanvasClosure,
} from '../../support/canvasExecutionSelection';
import { getE2eApiCalls, stubE2eJsonApi } from '../../support/e2eApiStub';
import { pressNativeKey } from '../../support/nativeKeyboard';
import {
  openWorkbenchModel,
  visitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

const viewport = '[data-testid="canvas-viewport"]:visible';
const candidates = '[data-slot="canvas-preview-output-choices"]';
const modelCard = '.react-flow__node[data-id="join-transform"]';

function visitTwoOutputs(): void {
  const draft = stubWorkbenchScenario('saved-join', { allowPreview: true, allowSql: true });
  const first = draft.nodes.find((node) => node.id === 'join-transform')!;
  const second = { ...first, id: 'other-model', name: 'Other orders' };
  const membership = {
    nodeIds: [...draft.nodeIds, second.id],
    nodePositions: { ...draft.nodePositions, [second.id]: { x: 445, y: 595 } },
    nodes: [...draft.nodes, second],
    edges: [
      ...draft.edges,
      ...draft.edges.map((edge) => ({ ...edge, id: 'other-' + edge.id, targetId: second.id })),
    ],
  };
  Object.assign(draft, membership, {
    canvases: draft.canvases?.map((doc) =>
      doc.canvas.id === draft.activeCanvasId ? { ...doc, ...membership } : doc
    ),
  });
  visitWorkbenchCanvas();
}

describe('Flow command context', () => {
  for (const size of [1400, 1024, 1440]) {
    it('opens the model on the first double click with the inspector closed at ' + size, () => {
      cy.viewport(size, 900);
      stubWorkbenchScenario('saved-join', { allowPreview: true });
      visitWorkbenchCanvas();
      openWorkbenchModel();
    });
  }
  it('reveals model inputs when there is no selectable output', () => {
    cy.viewport(1280, 800);
    stubWorkbenchScenario('pending-join', { allowPreview: true });
    visitWorkbenchCanvas();
    cy.get('#shell-operational-problems').click();
    cy.get('[data-slot="shell-review-output"]').should('not.exist');
    cy.get('[data-view="problems"]').contains('button', 'Review inputs').focus();
    pressNativeKey('Enter');
    cy.get('[data-view="problems"]').should('not.exist');
    cy.get('[data-slot="canvas-node-workbench-panel"] [aria-selected="true"]').should(
      'contain.text',
      'Inputs'
    );
    cy.get('[role="dialog"]').should('not.exist');
    cy.then(() => expect(getE2eApiCalls(/\/preview|\/runs$/, 'POST')).to.have.length(0));
  });
  it('reviews two outputs together without requesting a plan', () => {
    cy.viewport(1440, 900);
    visitTwoOutputs();
    cy.get(candidates).find('[aria-haspopup="dialog"]').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Customer orders').click();
      cy.contains('label', 'Other orders').click();
      cy.get('[data-slot="flow-publication-limit"]').select('2');
      cy.contains('button', 'View plan').click();
    });
    cy.get('[data-slot="canvas-plan-scope"]')
      .should('be.visible')
      .and('contain.text', 'Customer orders')
      .and('contain.text', 'Other orders')
      .and('contain.text', 'Concurrent publications')
      .and('contain.text', '2');
    cy.get('[data-slot="shell-preview-command"]').should('be.enabled');
    cy.get('[data-slot="shell-run-command"]').should('be.disabled');
    cy.then(() => expect(getE2eApiCalls(/\/preview|\/runs$/, 'POST')).to.have.length(0));
  });
  it('resolves an ambiguous output from Problems and requires review when inspection departs from that target', () => {
    cy.viewport(1440, 900);
    visitTwoOutputs();
    const choose = '[data-slot="shell-review-output"]';
    const preview = '[data-slot="shell-preview-command"]';
    const run = '[data-slot="shell-run-command"]';
    cy.get(choose).should('be.visible').and('contain.text', 'Choose output');
    cy.get(preview).should('not.exist');
    cy.get('#shell-operational-problems').click();
    cy.contains('button', 'Review Flow outputs').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Customer orders').should('be.visible');
      cy.contains('label', 'Other orders').click();
      cy.contains('button', 'View plan').click();
    });
    cy.get('[role="dialog"]').should('not.exist');
    cy.get(candidates).find('[aria-haspopup="dialog"]').should('contain.text', 'Other orders');
    cy.get(preview).should('be.enabled');
    cy.get('[data-slot="shell-plan-destination"]')
      .should('be.visible')
      .and('contain.text', 'Other orders →');
    cy.get(
      '[data-slot="canvas-explorer-panel"]:visible [data-element-id="join-transform"]'
    ).click();
    cy.get(choose).should('contain.text', 'Other orders');
    cy.get(candidates).find('[aria-haspopup="dialog"]').should('contain.text', 'Other orders');
    cy.get(preview).should('not.exist');
    cy.get(run).should('not.exist');
    cy.get(choose).click();
    cy.get('[data-slot="canvas-explorer-panel"]:visible [data-element-id="other-model"]').should(
      'have.attr',
      'aria-pressed',
      'true'
    );
    cy.get(preview).should('be.enabled');
    cy.then(() => expect(getE2eApiCalls(/\/preview|\/runs$/, 'POST')).to.have.length(0));
  });
});

describe('Canvas visual audit', () => {
  beforeEach(() => {
    cy.viewport(1223, 637);
    const draft = stubWorkbenchScenario('saved-join', { allowPreview: true });
    cy.wrap(draft.nodes.find(({ role }) => role === 'input')!.id).as('previewInput');
    visitWorkbenchCanvas();
  });

  it('offers a stable output target while the graph details are compact', () => {
    cy.get(`${modelCard} [data-slot="graph-node-card-title"]`).click();
    cy.get(`${viewport} .react-flow__controls-zoomout`).click().click();
    cy.get(viewport).should('have.attr', 'data-overview', 'true');
    cy.get(`${modelCard} [data-slot="graph-node-card-columns"]`).should('not.be.visible');
    cy.contains('button', 'Inspect output')
      .should(($button) => {
        const bounds = $button[0]!.getBoundingClientRect();
        expect(bounds.width).to.be.at.least(24);
        expect(bounds.height).to.be.at.least(24);
      })
      .focus();
    pressNativeKey('Enter');
    cy.get('[data-slot="canvas-node-workbench-panel"] [aria-selected="true"]').should(
      'contain.text',
      'Columns'
    );
    cy.screenshot('canvas-overview-inspector', { capture: 'viewport' });
  });

  it('returns to the same Canvas and selects an admitted output without creating a Preview', () => {
    cy.get<string>('@previewInput').then((id) => {
      cy.get(`.react-flow__node[data-id="${id}"] [data-slot="graph-node-card-title"]`).rightclick();
    });
    cy.contains('[role="menuitem"]', /^Select for execution$/).click();
    cy.get('#shell-operational-problems').click();
    cy.contains('button', 'Review Flow outputs').focus();
    pressNativeKey('Enter');
    cy.get('[data-view="problems"]').should('not.exist');
    cy.get(candidates).find('button').should('have.length', 1).and('be.focused');
    pressNativeKey('Enter');
    cy.get(modelCard).should('have.class', 'selected');
    cy.get(modelCard)
      .find('[data-slot="canvas-output-plan"]')
      .should('have.attr', 'aria-pressed', 'true');
    cy.get('[data-slot="canvas-plan-scope"]').should('be.visible').and('contain.text', 'Inputs');
    cy.contains('button', 'Hide plan').click();
    cy.get('[data-slot="canvas-plan-scope"]').should('not.exist');
    cy.get(modelCard).find('[data-slot="canvas-output-plan"]').focus();
    pressNativeKey('Enter');
    cy.get('[data-slot="canvas-plan-scope"]').should('be.visible');
    cy.get('[data-slot="shell-preview-command"]').should('be.enabled');
    cy.then(() => expect(getE2eApiCalls(/\/preview/, 'POST')).to.have.length(0));
  });

  it('reveals Canvas and focuses the affected model materialization from the Model tab', () => {
    const { code, cause, reason } = DVT_REJECTIONS.runDispositionUnsupported;
    const details = parsePlanPreviewRejectedOutcome({
      contractVersion: '1.0.0',
      kind: 'selection-rejected',
      rejection: { code, cause, reason },
    });
    stubE2eJsonApi(
      'POST',
      '/plans/preview',
      { error: { type: 'unprocessable', reason: 'plan_rejected', details } },
      { statusCode: 422 }
    );

    selectCanvasClosure(['join-transform']);
    openWorkbenchModel();
    cy.get('#canvas-workspace-tab').should('have.attr', 'aria-selected', 'false');
    clickPreviewExecutionPlan();

    const dialog = '[data-testid="plan-preview-modal"]';
    const materialization =
      '[data-model-id="join-transform"] select[name="dvt-transform-materialization"]';
    cy.get(dialog).contains('button', 'Review materialization').focus();
    pressNativeKey('Enter');
    cy.get(dialog).should('not.exist');
    cy.get('#canvas-workspace-tab').should('have.attr', 'aria-selected', 'true');
    cy.get(materialization).should('be.visible').and('be.focused').and('have.value', 'view');
    pressNativeKey('ArrowDown');
    cy.get(materialization).should('have.value', 'table');
  });
});
