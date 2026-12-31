/**
 * Owned concern: prove Input authoring persists while Output stays passive.
 * @baseline GH-3572: a visible count alone cannot distinguish a write from stale presentation.
 * @decision Report submitted bindings beside the original negative UI boundary.
 * @consequence A failure reports the view, visible tabs and submitted bindings together.
 * @version 1.0.0
 */
import {
  connectCanvasNodes,
  dragCanvasNodeByViewportDelta,
} from '../../support/canvasGraphAuthoring';
import { keepCanvasSourceExpanded } from '../../support/canvasNodeInteraction';
import { getE2eApiCalls, waitForE2eApiCall } from '../../support/e2eApiStub';
import { leaveOverview } from '../../support/relationalWorkbench/columns';

import {
  dropInspectorField,
  savedLineageBindings,
  assertOrderIdEndpoints,
  assertNoOutputAuthoring,
  assertSavedWithoutSemantics,
  removeInput,
  assertPassiveOutput,
  dropPublishedField,
} from './canvasColumnLineageControls';
import {
  rejectIncompatiblePublication,
  repairChangedProducerFields,
} from './canvasColumnLineageRepair.proof';
import {
  node,
  expand,
  showAll,
  visitInputs,
  reloadLineageCanvas,
} from './canvasColumnLineageScenario';

function assertRestoredSourceLineage(): void {
  // The remounted Source starts with five ports. Its sixth binding must still be recoverable.
  cy.get('.react-flow__edge-columnLineage').should('have.length', 5).and('be.visible');
  showAll('source-orders');
  cy.get('.react-flow__edge-columnLineage').should('have.length', 6).and('be.visible');
  assertOrderIdEndpoints();
}

describe('Producer fields enter Input; Output is passive', () => {
  it(
    'denies Input repair and ready Output after an incompatible retained producer change',
    rejectIncompatiblePublication
  );
  it(
    'explicitly repairs missing model inputs, saves and reloads the unchanged consumer semantics',
    repairChangedProducerFields
  );
  it('drags one published column from source properties into a disconnected Model and reloads it', () => {
    visitInputs({ disconnected: true, sourceInspectorOrdering: true });
    cy.viewport(1280, 720);
    keepCanvasSourceExpanded('source-orders');
    node('source-orders').find('[data-slot="canvas-node-shell"]').click(40, 18);
    // The card opens Overview; explicit column inspection still owns the published-column drag.
    cy.get('[data-slot="canvas-node-workbench-tab-general"]').should(
      'have.attr',
      'aria-selected',
      'true'
    );
    cy.get('[data-slot="canvas-node-workbench-tab-columns"]').click();
    cy.get('[data-slot="canvas-node-workbench-tab-columns"]').should(
      'have.attr',
      'aria-selected',
      'true'
    );
    cy.get('.react-flow__controls-fitview').click();
    const field = '[data-slot="source-column-row"][data-column-name="customer"]';
    cy.get(field).should('be.visible').and('have.attr', 'draggable', 'true');
    dropInspectorField(field);
    node('model-orders').contains('[role="tab"]', 'Input (1)').should('exist');
    dropInspectorField(field);
    cy.get('[data-slot="canvas-node-workbench-tab-columns"]').should(
      'have.attr',
      'aria-selected',
      'true'
    );
    cy.get('[data-slot="canvas-node-workbench-close"]').click();
    cy.viewport(1920, 1080);
    cy.get('.react-flow__controls-fitview').click();
    node('model-orders').contains('[role="tab"]', 'Input (1)').should('be.visible');
    expand('model-orders');
    node('model-orders')
      .find('[data-slot="graph-node-column-piece"]')
      .should('have.length', 1)
      .and('contain.text', 'customer');
    cy.wrap(null).should(() => {
      expect(savedLineageBindings('source-orders')).to.deep.equal([
        { inputId: 'input:source-orders:customer', producerFieldId: 'customer' },
      ]);
    });
    assertSavedWithoutSemantics();
    cy.screenshot('source-properties-one-field');
    reloadLineageCanvas();
    node('model-orders').contains('[role="tab"]', 'Input (1)').should('be.visible');
    node('model-orders').contains('[role="tab"]', 'Output (Not configured)').should('be.visible');
  });

  it('connects a producer without inventing operations or published fields', () => {
    visitInputs({ disconnected: true });
    let flowWarnings: sinon.SinonSpy;
    cy.window().then((window) => {
      flowWarnings = cy.spy(window.console, 'warn');
    });
    connectCanvasNodes('Orders source', 'Orders Model');
    waitForE2eApiCall('/workspace/graph/draft', 'PUT');
    expand('source-orders');
    expand('model-orders');
    cy.get('.react-flow__edge-columnLineage').should('have.length', 5);
    showAll('source-orders');
    cy.get('.react-flow__edge-columnLineage').should('have.length', 5);
    showAll('model-orders');
    node('model-orders').contains('[role="tab"]', 'Input (6)').should('be.visible');
    cy.get('.react-flow__edge-columnLineage').should('have.length', 6);
    node('model-orders').find('[data-slot="graph-node-column-remainder-toggle"]').click();
    cy.get('.react-flow__edge-columnLineage').should('have.length', 5);
    showAll('model-orders');
    cy.get('.react-flow__edge-columnLineage').should('have.length', 6);
    assertOrderIdEndpoints();
    cy.get('.react-flow__controls-zoomout').click();
    cy.get('[data-testid="canvas-viewport"]').should('have.attr', 'data-overview');
    cy.get('.react-flow__edge-columnLineage').should('not.exist');
    node('model-orders')
      .find(
        '[data-slot="graph-node-grouped-sources"] [data-source-id="source-orders"][data-model-id="model-orders"]'
      )
      .should('be.visible');
    const cards = '[data-slot="canvas-card-density"]';
    cy.get(cards).should('have.attr', 'aria-pressed', 'true').click();
    cy.get('.react-flow__edge-dependency').should('be.visible');
    assertRestoredSourceLineage();
    cy.get(cards).should('have.attr', 'aria-pressed', 'false').click();
    cy.get('.react-flow__edge-columnLineage').should('not.exist');
    leaveOverview();
    cy.get('[data-testid="canvas-viewport"]').should('not.have.attr', 'data-overview');
    assertRestoredSourceLineage();
    dragCanvasNodeByViewportDelta('Orders Model', { x: -110, y: 84 }, { nodeId: 'model-orders' });
    assertOrderIdEndpoints();
    expand('source-orders');
    cy.get('.react-flow__edge-columnLineage').should('not.exist');
    expand('source-orders');
    assertOrderIdEndpoints();
    node('model-orders')
      .find('[data-port-variant="column"][data-port="source"]')
      .should('not.exist');
    assertNoOutputAuthoring();
    cy.get('.react-flow__edge-columnLineage').should('not.exist');
    assertSavedWithoutSemantics();
    cy.then(() => {
      const missingHandles = flowWarnings
        .getCalls()
        .filter((call) => String(call.args[0]).includes('error#008'));
      expect(missingHandles, 'derived edges always reference two mounted ports').to.be.empty;
    });
  });

  it('removes and restores a second producer field through Input and reloads the binding', () => {
    visitInputs({ secondProducer: true });
    connectCanvasNodes('Health check', 'Orders Model');
    waitForE2eApiCall('/workspace/graph/draft', 'PUT');
    expand('source-orders');
    expand('source-health-check');
    expand('model-orders');
    showAll('source-orders');
    showAll('model-orders');
    node('model-orders').contains('[role="tab"]', 'Input (8)').should('be.visible');
    cy.get('.react-flow__edge-columnLineage').should('have.length', 8);
    removeInput('id');
    node('model-orders').contains('[role="tab"]', 'Input (7)').should('be.visible');
    dropPublishedField('source-health-check', 'id');
    node('model-orders').contains('[role="tab"]', 'Input (8)').should('be.visible');
    cy.get('.react-flow__edge-columnLineage[aria-label="id → id"]').should('exist');
    cy.wrap(null).should(() => {
      expect(savedLineageBindings('source-health-check')).to.deep.include({
        inputId: 'input:source-health-check:id',
        producerFieldId: 'id',
      });
    });
    assertNoOutputAuthoring();
    assertSavedWithoutSemantics();
    reloadLineageCanvas();
    node('model-orders').contains('[role="tab"]', 'Input (8)').should('be.visible');
    node('model-orders').contains('[role="tab"]', 'Output (Not configured)').should('be.visible');
  });

  it('does not accept a field drop on Output', () => {
    visitInputs();
    expand('source-orders');
    expand('model-orders');
    removeInput('customer');
    node('model-orders').contains('[role="tab"]', 'Input (5)').should('be.visible');
    assertNoOutputAuthoring();
    dropPublishedField('source-orders', 'customer', 'Output');
    assertPassiveOutput();
    node('model-orders').contains('[role="tab"]', 'Input (5)').should('be.visible');
    node('model-orders').contains('[role="tab"]', 'Output (Not configured)').should('be.visible');
    node('model-orders').contains('[role="tab"]', 'Input (5)').click();
    dropPublishedField('source-orders', 'customer');
    node('model-orders').contains('[role="tab"]', 'Input (6)').should('be.visible');
    assertSavedWithoutSemantics();
  });

  it('exposes localized Input connectors without selection toggles', () => {
    visitInputs({ language: 'es' });
    let writesBeforeDisclosure = 0;
    cy.then(() => {
      writesBeforeDisclosure = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
    });
    expand('source-orders');
    node('source-orders').find('[data-slot="graph-node-column-output-state"]').should('not.exist');
    node('source-orders').find('[data-slot="graph-node-column-output-check"]').should('not.exist');
    node('source-orders').find('[aria-label="Conectar salida de order_id"]').should('be.visible');
    node('source-orders')
      .find('[data-slot="graph-node-column-piece"][data-column-name="order_id"]')
      .should('have.attr', 'draggable', 'true');
    expand('source-orders');
    expand('source-orders');
    cy.then(() =>
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writesBeforeDisclosure)
    );
    expand('model-orders');
    node('source-orders').find('[aria-label="Conectar salida de order_id"]').should('be.visible');
    node('model-orders').find('[aria-label="Asignar a order_id"]').should('be.visible');
    node('model-orders').find('[data-slot="graph-node-column-output-state"]').should('not.exist');
    cy.injectAxe();
    cy.checkA11y('[data-slot="canvas-viewport-context-surface"]', {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      includedImpacts: ['serious', 'critical'],
    });
  });
});
