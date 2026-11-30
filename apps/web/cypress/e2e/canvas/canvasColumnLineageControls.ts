/** Drive and inspect mapped fields on the producer and consumer cards. */
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';

import { createCanvasColumnHandleId } from '../../../src/app/views/canvas/canvasColumnHandleIdentity';
import { canvasInputSlotId } from '../../../src/app/views/canvas/canvasInputBindings';
import { assertCanvasEdgeEndpoint } from '../../support/canvasEdgeEndpoint';
import { getE2eApiCalls } from '../../support/e2eApiStub';

import { node, submittedLineageDraft } from './canvasColumnLineageScenario';

export function assertOrderIdEndpoints(): void {
  const fieldId = 'order_id';
  const producerId = 'source-orders';
  const consumerId = 'model-orders';
  const ends = [
    { direction: 'source', nodeId: producerId, columnId: fieldId, side: 'right' },
    {
      direction: 'target',
      nodeId: consumerId,
      columnId: canvasInputSlotId(producerId, fieldId),
      side: 'left',
    },
  ] as const;
  cy.get<SVGPathElement>(
    '.react-flow__edge-columnLineage[aria-label="order_id → order_id"] [data-slot="canvas-column-lineage-edge"]'
  ).should(([path]) => {
    expect(path, 'the mapped field path').to.exist;
    for (const end of ends) {
      const handleId = createCanvasColumnHandleId(end);
      const handle = path!.ownerDocument.querySelector('[data-handleid="' + handleId + '"]');
      expect(handle, handleId).to.exist;
      assertCanvasEdgeEndpoint(path!, handle!, end.side, 1.5);
    }
  });
}
export function assertNoOutputAuthoring(): void {
  node('model-orders').contains('[role="tab"]', 'Output (Not configured)').click();
  node('model-orders').find('[role="status"]').should('have.text', 'Not configured');
  node('model-orders').find('[data-slot="graph-node-column-row"]').should('not.exist');
  node('model-orders').find('[data-slot="graph-node-column-output-state"]').should('not.exist');
  node('model-orders').contains('Map compatible columns').should('not.exist');
}
export function assertSavedWithoutSemantics(): void {
  cy.wrap(null).should(() => {
    const consumer = submittedLineageDraft().nodes.find((entry) => entry.id === 'model-orders');
    expect(consumer).to.exist;
    expect(consumer?.metadata ?? {}).not.to.have.property('transformAuthoring');
  });
}
export function removeInput(name: string): void {
  cy.get(`.react-flow__edge-columnLineage[aria-label="${name} → ${name}"]`).trigger('keydown', {
    key: ' ',
    code: 'Space',
    force: true,
  });
  cy.get(`button[aria-label="Remove mapping ${name} to ${name}"]`).click({ force: true });
}
export function assertPassiveOutput(): void {
  node('model-orders').should(($model) => {
    const writes = getE2eApiCalls('/workspace/graph/draft', 'PUT').map((call) => {
      const { draft } = call.body as { draft: WorkspaceGraphAuthoringDraft };
      return draft.edges.find(
        (edge) => edge.sourceId === 'source-orders' && edge.targetId === 'model-orders'
      )?.metadata?.inputBindings;
    });
    const tabs = $model
      .find('[role="tab"]')
      .toArray()
      .map((tab) => tab.textContent);
    const evidence = JSON.stringify({ tabs, writes });
    expect(tabs, evidence).to.deep.equal(['Input (5)', 'Output (Not configured)']);
    expect($model.find('[role="tab"][aria-selected="true"]').text(), evidence).to.equal(
      'Output (Not configured)'
    );
  });
}
export function dropPublishedField(producerId: string, name: string, view = 'Input'): void {
  const transfer = new DataTransfer();
  node(producerId)
    .find(`[data-slot="graph-node-column-piece"][data-column-name="${name}"]`)
    .trigger('dragstart', { dataTransfer: transfer });
  node('model-orders')
    .contains('[role="tab"]', `${view} (`)
    .should('have.attr', 'aria-selected', 'true');
  node('model-orders')
    .find('[role="tabpanel"]')
    .trigger('dragover', { dataTransfer: transfer })
    .trigger('drop', { dataTransfer: transfer });
  node(producerId)
    .find(`[data-slot="graph-node-column-piece"][data-column-name="${name}"]`)
    .trigger('dragend', { dataTransfer: transfer });
}

export function savedLineageBindings(producerId: string): readonly unknown[] | undefined {
  const edges = submittedLineageDraft().edges.filter(
    (edge) => edge.sourceId === producerId && edge.targetId === 'model-orders'
  );
  expect(edges, 'unique producer dependency').to.have.length(1);
  const bindings = edges[0]?.metadata?.inputBindings as { fields?: readonly unknown[] } | undefined;
  return bindings?.fields;
}

export function dropInspectorField(field: string): void {
  cy.window().then((win) => {
    const transfer = new win.DataTransfer();
    cy.get(field).trigger('dragstart', { dataTransfer: transfer });
    node('model-orders')
      .find('[data-slot="canvas-node-shell"]')
      .trigger('dragover', { dataTransfer: transfer })
      .trigger('drop', { dataTransfer: transfer });
    cy.get(field).trigger('dragend', { dataTransfer: transfer });
  });
}
