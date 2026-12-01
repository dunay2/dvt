import type { DvtSubstraitSemanticDocumentV1, WorkspaceGraphAuthoringNode } from '@dvt/contracts';

import { CompileCanvasModelSqlQuery } from '../../../src/application/services/compileCanvasModelSqlQuery.js';

import {
  modelSqlHarness,
  sqlAuth,
  sqlTarget,
  type ModelSqlHarness,
} from './canvasModelSql.fixtures.js';
import { fixture, node, reference } from './dbtModelProducer.fixtures.js';

const model = {
  ...reference,
  uniqueId: 'model.demo.pedidos',
  fields: [
    { fieldId: 'pedido-id', name: 'order_id', dataType: 'text', nullable: true },
    { fieldId: 'pedido-amount', name: 'amount', dataType: 'numeric', nullable: true },
  ],
};

const instance: WorkspaceGraphAuthoringNode = {
  ...node,
  name: 'pedidos',
  metadata: { dbtModelReference: model },
};

export function retainedDbtHarness(): ModelSqlHarness & {
  file: ReturnType<typeof fixture>;
  target: WorkspaceGraphAuthoringNode;
} {
  const h = modelSqlHarness();
  const target = h.draft.nodes.find((candidate) => candidate.id === sqlTarget.transformNodeId)!;
  const file = fixture('SELECT order_id, amount FROM raw.orders', model);
  h.draft.nodes = [instance, target];
  h.draft.nodeIds = [instance.id, target.id];
  h.draft.nodePositions = { [instance.id]: { x: 0, y: 0 }, [target.id]: { x: 200, y: 0 } };
  h.draft.edges = [
    { id: 'pedidos-target', sourceId: instance.id, targetId: target.id, relation: 'lineage' },
  ];
  h.modelProducers.resolve.mockImplementation((nodes, auth) => file.resolver.resolve(nodes, auth));
  return { ...h, file, target };
}

export async function proposeSql(
  h: ModelSqlHarness,
  sql: string
): Promise<DvtSubstraitSemanticDocumentV1> {
  const { draftRevision, contextSha256 } = await h.query.execute(sqlTarget, sqlAuth);
  const compilation = await new CompileCanvasModelSqlQuery(h.query).execute(
    { ...sqlTarget, draftRevision, contextSha256, sql },
    sqlAuth
  );
  if (compilation.status !== 'valid') throw new Error(JSON.stringify(compilation.diagnostics));
  return compilation.semanticDocument;
}

export function retainModel(
  target: WorkspaceGraphAuthoringNode,
  document: DvtSubstraitSemanticDocumentV1
): void {
  target.metadata = {
    transformAuthoring: { version: 'v1', mode: 'substrait', semanticDocument: document },
  };
}
