/** Lower a proposed SQL buffer through canonical producer admission; never persist it. */
import {
  decodeDvtSubstraitPlanV1,
  type ModelSqlInputAddition,
  type TransformSqlDraftDataSampleRequest,
} from '@dvt/contracts';
import { projectSubstraitProducerGraph } from '@dvt/postgres-projection';
import { resolveProducerDocuments, type ProducerGraph } from '@dvt/substrait-analysis';

import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import { CanvasModelSqlUnavailableError } from '../ports/canvasModelSql.js';

import type { CompileCanvasModelSqlQuery } from './compileCanvasModelSqlQuery.js';

function bindAdditionalFields(
  edge: ProducerGraph['edges'][number],
  targetId: string,
  additions: readonly ModelSqlInputAddition[]
) {
  const bindings = edge.inputBindings;
  if (!bindings || edge.targetId !== targetId) return edge;
  const published = new Set(bindings.fields.map((field) => field.producerFieldId));
  const fields = [...bindings.fields];
  for (const { nodeId, columnId } of additions) {
    if (nodeId !== edge.sourceId || published.has(columnId)) continue;
    fields.push({
      producerFieldId: columnId,
      inputId: `input:${encodeURIComponent(nodeId)}:${encodeURIComponent(columnId)}`,
    });
    published.add(columnId);
  }
  return { ...edge, inputBindings: { ...bindings, fields } };
}

export class PrepareCanvasSqlDraftProjection {
  public constructor(private readonly compilation: Pick<CompileCanvasModelSqlQuery, 'prepare'>) {}

  public async execute(
    input: TransformSqlDraftDataSampleRequest,
    context: AuthorizedExecutionContext
  ) {
    const { response, prepared } = await this.compilation.prepare(input, context);
    if (response.status !== 'valid')
      throw new CanvasModelSqlUnavailableError('invalid_model', response.diagnostics);
    const connectionRef = prepared.response.connectionRef;
    if (connectionRef == null) throw new CanvasModelSqlUnavailableError('input_unavailable');
    const documents = new Map(prepared.graph.documents);
    documents.set(input.transformNodeId, {
      plan: decodeDvtSubstraitPlanV1(response.semanticDocument),
      sidecar: response.semanticDocument.sidecar,
    });
    const projection = await projectSubstraitProducerGraph({
      ...prepared.graph,
      documents,
      edges: prepared.graph.edges.map((edge) =>
        bindAdditionalFields(edge, input.transformNodeId, response.inputAdditions)
      ),
      externalProjections: prepared.externalProjections,
    });
    const available = new Map(documents);
    for (const [id, producer] of prepared.graph.externalProducers ?? [])
      available.set(id, producer.document);
    const consumed = resolveProducerDocuments(input.transformNodeId, available);
    const modelRefs = [...prepared.modelRefs].flatMap(([id, provenance]) =>
      consumed.has(id) ? [provenance] : []
    );
    return {
      response,
      projection,
      connectionRef,
      modelRefs,
      semanticPlanSha256: response.semanticDocument.semanticPlan.sha256,
    };
  }
}
