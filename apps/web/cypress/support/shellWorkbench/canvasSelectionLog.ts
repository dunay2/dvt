/** Verify Canvas switching, a rejected save and the durable shell log in one session. */
import { stubStatefulCanvasDraftAuthoring } from '../canvasDraftAuthoring';
import { getE2eApiCalls } from '../e2eApiStub';

const search =
  '[data-slot="canvas-workspace-surface"] [data-slot="canvas-explorer-catalogue-search"]';
const history = '[data-slot="shell-feedback-history"]';

function returnToInitialCanvas(title: string): void {
  const form = '[data-slot="canvas-document-name-form"]';
  cy.get('[data-slot="canvas-new"]').click();
  cy.get('[data-slot="canvas-create-document"]').click();
  cy.get(form).find('input').type('Review Canvas');
  cy.get(form).find('button[type="submit"]').click();
  cy.contains('[role="tab"]', /^Review Canvas$/).should('have.attr', 'aria-selected', 'true');
  cy.get(search).click().type('orders');
  cy.get(search).then(($search) => {
    const input = $search[0]!;
    const { x, y, width } = input.getBoundingClientRect();
    cy.contains('[role="tab"]', title).click();
    cy.contains('[role="tab"]', title).should('have.attr', 'aria-selected', 'true');
    cy.get(search).should(($current) => {
      expect($current[0]).to.equal(input);
      const bounds = $current[0]!.getBoundingClientRect();
      expect(bounds.x).to.be.closeTo(x, 1);
      expect(bounds.y).to.be.closeTo(y, 1);
      expect(bounds.width).to.be.closeTo(width, 1);
    });
  });
  cy.get(search).should('have.value', 'orders');
}

function expectSelectionRejected(title: string): void {
  const failure = 'Could not open the Canvas. The current tab is still active.';
  const errors = '[data-sonner-toast][data-type="error"]';
  cy.get(errors).should('have.length', 1).and('contain.text', failure);
  cy.get(errors).contains(failure).should('be.visible');
  cy.contains('[role="tab"]', title).should('have.attr', 'aria-selected', 'true');
  cy.get(search).should('have.value', 'orders');
  cy.get('[data-slot="canvas-draft-save-status"]').should('not.exist');
  cy.get('[data-slot="canvas-canvas-tab-close"][aria-label$=": Review Canvas"]').click();
  cy.contains('[role="tab"]', /^Review Canvas$/).should('not.exist');
}

function expectOperationLog(): void {
  cy.get('#shell-operational-log').click();
  cy.get(`${history} li[data-operation="open"][data-severity="success"]`).should(
    'contain.text',
    'Canvas opened'
  );
  cy.get(`${history} li[data-severity="error"]`).should(
    'contain.text',
    'Could not open the Canvas.'
  );
  cy.get(`${history} li[data-operation="close"]`)
    .should('contain.text', 'Review Canvas')
    .and('contain.text', 'e2e-principal');
  cy.get(`${history} time`).should('have.length', 4).first().should('have.attr', 'datetime');
}

export function assertCanvasSelectionLog(visitCanvas: () => void): void {
  let rejectSave = false;
  const draft = stubStatefulCanvasDraftAuthoring({
    canvasKind: 'transformation',
    substraitInnerJoin: true,
    rejectSave: () => rejectSave,
  });
  visitCanvas();
  returnToInitialCanvas(draft.canvas.title);
  cy.then(() => {
    const saveCount = (): number => getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
    const before = saveCount();
    rejectSave = true;
    cy.contains('[role="tab"]', /^Review Canvas$/).click();
    cy.wrap(null).should(() => expect(saveCount()).to.equal(before + 1));
  });
  expectSelectionRejected(draft.canvas.title);
  expectOperationLog();

  visitCanvas();
  cy.contains('[role="tab"]', /^Review Canvas$/).should('be.visible');
  cy.contains('[role="tab"]', draft.canvas.title).should('have.attr', 'aria-selected', 'true');
  cy.get('#shell-operational-log').click();
  cy.get(`${history} li[data-operation="close"]`).should('contain.text', 'e2e-principal');
}
