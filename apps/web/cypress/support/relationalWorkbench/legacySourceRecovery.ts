import { ConnectedSourceRefSchema, WorkspaceGraphDraftSaveRequestSchema } from '@dvt/contracts';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import { projectWorkspaceGraphAuthoringDraftSemanticGraph } from '../../../src/app/services/workspace/workspaceGraphDraftProjection';
import { projectCanonicalNodeToAuthoringNode } from '../../../src/app/views/canvas/canvasDraftAuthoring';
import { encodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { normalizeProjectCanvasDraft } from '../../../src/app/views/canvas/canvasProjectCanvasLifecycle';
import { createSourceJoin } from '../../../src/app/views/canvas/canvasSourceJoin';
import { API_ACKNOWLEDGEMENT_TIMEOUT_MS } from '../apiAcknowledgement';
import { getE2eApiCalls } from '../e2eApiStub';

import { savedOutputs } from './savedOutputs';
import { stubWorkbenchScenario } from './scenario';

type Draft = ReturnType<typeof stubWorkbenchScenario>;
type RelationIndex = ReturnType<typeof deriveSubstraitSchemas>['index'];

type LegacySourceRecovery = {
  index: RelationIndex;
  clientId: string;
  ordersId: string;
  sources: Draft['nodes'];
  edges: Draft['edges'];
  reads: ReturnType<typeof savedOutputs>['operands'];
};

/** Retain full physical Reads while reproducing the captured legacy partial Input bindings. */
export function stubLegacySourceRecovery(): LegacySourceRecovery {
  const draft = stubWorkbenchScenario('saved-join');
  const client = draft.nodes.find((node) => node.id === 'source-customers')!;
  const orders = draft.nodes.find((node) => node.id === 'source-orders')!;
  const model = draft.nodes.find((node) => node.id === 'join-transform')!;
  client.name = 'client';
  const clientRef = {
    ...ConnectedSourceRefSchema.parse(client.metadata!.connectedSourceRef),
    sourceObjectId: 'relation/dvt/public/client',
  };
  client.metadata = {
    ...client.metadata,
    tableName: 'client',
    connectedSourceRef: clientRef,
    columns: [
      { name: 'client_id', type: 'text', nullable: true },
      { name: 'country', type: 'text', nullable: true },
    ],
  };
  orders.metadata = {
    ...orders.metadata,
    columns: [
      { name: 'order_id', type: 'bigint', nullable: true },
      { name: 'client_id', type: 'text', nullable: true },
      { name: 'customer', type: 'text', nullable: true },
      { name: 'amount', type: 'double', nullable: true },
    ],
  };
  const document = createSourceJoin({
    left: {
      source: { nodeId: client.id, schema: 'public', table: 'client', sourceRef: clientRef },
      fields: ['client_id', 'country'],
      fieldTypes: ['string', 'string'],
    },
    right: {
      source: {
        nodeId: orders.id,
        schema: 'public',
        table: 'orders',
        sourceRef: ConnectedSourceRefSchema.parse(orders.metadata.connectedSourceRef),
      },
      fields: ['order_id', 'client_id', 'customer', 'amount'],
      fieldTypes: ['i64', 'string', 'string', 'fp64'],
    },
    leftFieldName: 'client_id',
    rightFieldName: 'client_id',
    targetNodeId: model.id,
    outputs: [
      { side: 0, fieldName: 'client_id', name: 'client_id' },
      { side: 1, fieldName: 'order_id', name: 'order_id' },
      { side: 1, fieldName: 'amount', name: 'amount' },
    ],
  });
  model.metadata = {
    ...model.metadata,
    transformAuthoring: {
      version: 'v1',
      mode: 'substrait',
      semanticDocument: encodeDvtSubstraitSemanticDocument(document),
    },
  };
  draft.edges = draft.edges.map((edge) => ({
    ...edge,
    metadata: {
      ...edge.metadata,
      inputBindings: {
        version: 'v1',
        fields: (edge.sourceId === client.id
          ? ['client_id']
          : ['order_id', 'client_id', 'amount']
        ).map((name) => ({ inputId: `input:${edge.sourceId}:${name}`, producerFieldId: name })),
      },
    },
  }));
  const { canonicalNodes } = projectWorkspaceGraphAuthoringDraftSemanticGraph(draft);
  Object.assign(
    draft,
    normalizeProjectCanvasDraft({
      ...draft,
      nodes: canonicalNodes.map(projectCanonicalNodeToAuthoringNode),
    })
  );
  const { index } = deriveSubstraitSchemas(document);
  return {
    index,
    clientId: client.id,
    ordersId: orders.id,
    sources: structuredClone(draft.nodes.filter((node) => node.role === 'input')),
    edges: structuredClone(draft.edges),
    reads: [...index.relations.values()].filter((entry) => entry.relation.relType.case === 'read'),
  };
}

export function assertRecoveredSourceWrite(seed: LegacySourceRecovery): void {
  cy.wrap(null, { timeout: API_ACKNOWLEDGEMENT_TIMEOUT_MS }).should(() => {
    const calls = getE2eApiCalls('/workspace/graph/draft', 'PUT');
    expect(calls).to.have.length(1);
    const saved = WorkspaceGraphDraftSaveRequestSchema.parse(calls[0]!.body).draft;
    expect(
      saved.nodes.filter((node) => node.role === 'input'),
      'producer publications stay unchanged'
    ).to.deep.equal(seed.sources);
    expect(
      saved.edges.find((edge) => edge.sourceId === seed.ordersId),
      'other Input stays unchanged'
    ).to.deep.equal(seed.edges.find((edge) => edge.sourceId === seed.ordersId));
    const binding = saved.edges.find((edge) => edge.sourceId === seed.clientId)!.metadata!
      .inputBindings as { fields: Array<{ producerFieldId: string }> };
    expect(binding.fields.map((field) => field.producerFieldId)).to.deep.equal([
      'client_id',
      'country',
    ]);
    const output = savedOutputs();
    expect(output.outputs.map((field) => field.displayName)).to.deep.equal([
      'client_id',
      'order_id',
      'amount',
      'country',
    ]);
    expect(output.operands, 'complete physical Reads').to.deep.equal(seed.reads);
    const originalJoin = seed.index.relations.get(seed.index.rootId)!;
    expect(
      output.outputs.slice(0, 3),
      'existing occurrence outputs retain their identities'
    ).to.deep.equal(originalJoin.fields);
    expect(output.predicates[0]!.id).to.equal(originalJoin.binding.relationId);
    if (originalJoin.relation.relType.case !== 'join') throw new Error('Expected JOIN fixture');
    expect(output.predicates[0]!.inputs).to.deep.equal(originalJoin.inputs);
    expect(output.predicates[0]!.type).to.equal(originalJoin.relation.relType.value.type);
    expect(output.predicates[0]!.expression).to.deep.equal(
      originalJoin.relation.relType.value.expression
    );
  });
}
