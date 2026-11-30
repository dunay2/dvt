/** Prove explicit repair for a changed model publication, including persisted identities. */
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';

import { createCanvasColumnHandleId } from '../../../src/app/views/canvas/canvasColumnHandleIdentity';
import { applyDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtTransformAuthoringAuthority';
import { canvasInputSlotId } from '../../../src/app/views/canvas/canvasInputBindings';
import {
  createModelOutputDependencyFixture,
  createIncompatibleRetainedModelFixture,
  selectModelDependencyOutputs,
  modelDependencyDocument,
} from '../../../src/app/views/canvas/canvasModelOutputDependency.test-support';
import { resolveCanvasSubstraitGraphBindings } from '../../../src/app/views/canvas/canvasSubstraitGraphBindings';
import { getE2eApiCalls } from '../../support/e2eApiStub';

import {
  expand,
  node,
  showAll,
  submittedLineageDraft,
  visitCanonicalModels,
  reloadLineageCanvas,
} from './canvasColumnLineageScenario';

export function rejectIncompatiblePublication(): void {
  cy.then(() => createIncompatibleRetainedModelFixture()).then((graph) => {
    expect(() =>
      resolveCanvasSubstraitGraphBindings({ ...graph, node: graph.producer })
    ).not.to.throw();
    const saved = visitCanonicalModels(graph);
    const original = structuredClone(saved);
    node(graph.consumer.id).contains('[role="tab"]', 'Output (Unavailable)').should('be.visible');
    expand(graph.consumer.id);
    node(graph.consumer.id)
      .find('[data-slot="graph-node-column-row"] [data-port]')
      .should('not.exist');
    node(graph.consumer.id).contains('[role="tab"]', 'Output (Unavailable)').click();
    node(graph.consumer.id).find('[data-slot="graph-node-column-row"]').should('not.exist');
    cy.then(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
      expect(saved).to.deep.equal(original);
    });
  });
}

type ProducerGraph = Awaited<ReturnType<typeof createModelOutputDependencyFixture>>;
type ChangedProducer = Readonly<{
  graph: ProducerGraph;
  producer: ProducerGraph['producer'];
  nodes: ProducerGraph['nodes'];
  oldFields: ReadonlyMap<string, string>;
}>;

async function changedProducerFixture(): Promise<ChangedProducer> {
  const graph = await createModelOutputDependencyFixture();
  const narrowed = await selectModelDependencyOutputs(graph.producer, ['customer']);
  const producer = await selectModelDependencyOutputs(narrowed, ['order_id', 'customer', 'amount']);
  const nodes = graph.nodes.map((entry) => (entry.id === producer.id ? producer : entry));
  const producerRead = graph.consumerDocument.sidecar.relations.find(
    (entry) => entry.producerRef?.nodeId === producer.id
  )!;
  const oldFields = new Map<string, string>();
  for (const mapping of producerRead.producerRef!.fields) {
    const name = graph.consumerDocument.sidecar.fields.find(
      (field) => field.fieldId === mapping.fieldId
    )?.displayName;
    if (name != null) oldFields.set(name, mapping.producerFieldId);
  }
  return { graph, producer, nodes, oldFields };
}

function reconnectChangedFields({ graph, producer, oldFields }: ChangedProducer): void {
  node(graph.consumer.id).contains('[role="tab"]', 'Output (Unavailable)').should('be.visible');
  expand(producer.id);
  node(producer.id).contains('[role="tab"]', 'Output (3)').click();
  expand(graph.consumer.id);
  showAll(graph.consumer.id);
  for (const name of ['order_id', 'amount']) {
    const oldId = oldFields.get(name)!;
    const inputId = canvasInputSlotId(producer.id, oldId);
    node(graph.consumer.id)
      .find(`[data-field-id="${inputId}"]`)
      .should('have.attr', 'data-input-state', 'unresolved');
    node(producer.id)
      .find(`[data-slot="graph-node-column-piece"][data-column-name="${name}"]`)
      .closest('[data-slot="graph-node-column-row"]')
      .find('[data-port="source"]')
      .focus()
      .should('be.focused')
      .trigger('keydown', { key: 'Enter', code: 'Enter' });
    const targetHandle = createCanvasColumnHandleId({
      direction: 'target',
      nodeId: graph.consumer.id,
      columnId: inputId,
    });
    node(graph.consumer.id)
      .find(`[data-handleid="${targetHandle}"]`)
      .focus()
      .should('be.focused')
      .trigger('keydown', { key: 'Enter', code: 'Enter' });
    node(graph.consumer.id)
      .find(`[data-field-id="${inputId}"]`)
      .should('have.attr', 'data-input-state', 'available');
  }
  node(graph.consumer.id).contains('[role="tab"]', 'Output (3)').should('be.visible');
}

function assertRepairedDraft(
  { graph, producer, nodes, oldFields }: ChangedProducer,
  originalNodes: WorkspaceGraphAuthoringDraft['nodes']
): void {
  const draft = submittedLineageDraft();
  const authority = draft.nodes.find((entry) => entry.id === graph.consumer.id)?.metadata
    ?.transformAuthoring as { semanticDocument: unknown } | undefined;
  expect(authority, 'real submitted consumer authority').to.exist;
  const consumer = applyDvtSubstraitSemanticDocument(
    graph.consumer,
    authority!.semanticDocument as Parameters<typeof applyDvtSubstraitSemanticDocument>[1]
  );
  const document = modelDependencyDocument(consumer);
  expect(document.plan).to.deep.equal(graph.consumerDocument.plan);
  expect(document.sidecar.fields).to.deep.equal(graph.consumerDocument.sidecar.fields);
  expect(draft.nodes.filter((entry) => entry.id !== consumer.id)).to.deep.equal(
    originalNodes.filter((entry) => entry.id !== consumer.id)
  );
  expect(draft.edges.map(({ sourceId, targetId }) => ({ sourceId, targetId }))).to.deep.equal(
    graph.edges.map(({ sourceId, targetId }) => ({ sourceId, targetId }))
  );
  const bindings = draft.edges.find(
    (edge) => edge.sourceId === producer.id && edge.targetId === consumer.id
  )!.metadata!.inputBindings as {
    fields: Array<{ inputId: string; producerFieldId: string }>;
  };
  const publication = modelDependencyDocument(producer);
  for (const name of ['order_id', 'amount']) {
    const current = publication.sidecar.fields.find(
      (field) =>
        field.relationId === publication.sidecar.relations.at(-1)!.relationId &&
        field.displayName === name
    )!;
    expect(bindings.fields).to.deep.include({
      inputId: canvasInputSlotId(producer.id, oldFields.get(name)!),
      producerFieldId: current.fieldId,
    });
  }
  expect(() =>
    resolveCanvasSubstraitGraphBindings({
      node: consumer,
      nodes: nodes.map((entry) => (entry.id === consumer.id ? consumer : entry)),
      edges: draft.edges,
    })
  ).not.to.throw();
}

function assertReloadedFields({ graph, producer, oldFields }: ChangedProducer): void {
  reloadLineageCanvas();
  node(graph.consumer.id).contains('[role="tab"]', 'Output (3)').should('be.visible');
  expand(graph.consumer.id);
  node(graph.consumer.id).find('[data-slot="graph-node-column-piece"]').should('have.length', 5);
  for (const name of ['order_id', 'amount']) {
    node(graph.consumer.id)
      .find(`[data-field-id="${canvasInputSlotId(producer.id, oldFields.get(name)!)}"]`)
      .should('have.attr', 'data-input-state', 'available');
  }
  node(graph.consumer.id).find('[data-input-state="unresolved"]').should('not.exist');
}

export function repairChangedProducerFields(): void {
  cy.then(changedProducerFixture).then((fixture) => {
    const { graph, producer, nodes } = fixture;
    const saved = visitCanonicalModels({ ...graph, producer, nodes });
    const originalNodes = structuredClone(saved.nodes);
    reconnectChangedFields(fixture);
    cy.wrap(null).should(() => assertRepairedDraft(fixture, originalNodes));
    assertReloadedFields(fixture);
  });
}
