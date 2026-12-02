/** Lower a proposed SQL buffer through canonical producer admission; never persist it. */
import {
  decodeDvtSubstraitPlanV1,
  type ModelSqlInputAddition,
  type ModelSqlDiagnostic,
  type TransformSqlDraftDataSampleRequest,
} from '@dvt/contracts';
import {
  projectSubstraitProducerGraph,
  type ModelSqlSourceInput,
  type PostgresAstNode,
} from '@dvt/postgres-projection';
import { resolveProducerDocuments, type ProducerGraph } from '@dvt/substrait-analysis';

import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import { CanvasModelSqlUnavailableError } from '../ports/canvasModelSql.js';

import type { CompileCanvasModelSqlQuery } from './compileCanvasModelSqlQuery.js';
import { hasPostgresSqlParameters } from './postgresSqlParameters.js';
import { worksheetAstObject, type WorksheetAstObject } from './worksheetCanvasModelAst.js';

type ModelSqlScope = ReadonlySet<string>;
type ScopedModelSqlValue = readonly [value: unknown, inputs: ModelSqlScope];

function isLogicalRange(node: object, names: ReadonlySet<string>): boolean {
  const range = worksheetAstObject(worksheetAstObject(node)?.['RangeVar']);
  if (range == null) return false;
  const { catalogname, schemaname, relname } = range;
  return catalogname == null && schemaname == null && names.has(String(relname));
}

function withoutCteName(inputs: ModelSqlScope, cte: WorksheetAstObject): ModelSqlScope {
  const name = String(cte['ctename']);
  if (!inputs.has(name)) return inputs;
  const visible = new Set(inputs);
  visible.delete(name);
  return visible;
}

function modelSqlWithChildren(
  node: object,
  clause: WorksheetAstObject,
  inputs: ModelSqlScope
): ScopedModelSqlValue[] {
  const definitions = clause['ctes'];
  const ctes = Array.isArray(definitions)
    ? definitions
        .map((item) => worksheetAstObject(worksheetAstObject(item)?.['CommonTableExpr']))
        .filter((cte) => cte != null)
    : [];
  let visible = clause['recursive'] === true ? ctes.reduce(withoutCteName, inputs) : inputs;
  const children: ScopedModelSqlValue[] = [];
  for (const cte of ctes) {
    children.push([cte['ctequery'], visible]);
    visible = withoutCteName(visible, cte);
  }
  for (const [key, child] of Object.entries(node)) {
    if (key !== 'withClause') children.push([child, visible]);
  }
  return children;
}

function referencesPreparedInput(ast: PostgresAstNode, inputs: ModelSqlScope): boolean {
  const pending: ScopedModelSqlValue[] = [[ast, inputs]];
  while (pending.length > 0) {
    const [value, visible] = pending.pop()!;
    if (value == null || typeof value !== 'object') continue;
    if (isLogicalRange(value, visible)) return true;
    const clause = worksheetAstObject(worksheetAstObject(value)?.['withClause']);
    const children: ScopedModelSqlValue[] = clause
      ? modelSqlWithChildren(value, clause, visible)
      : Object.values(value).map((child) => [child, visible]);
    pending.push(...children);
  }
  return false;
}

function canExecuteWorkspaceSql(
  diagnostics: readonly ModelSqlDiagnostic[],
  ast: PostgresAstNode | undefined,
  inputs: readonly ModelSqlSourceInput[]
): boolean {
  if (ast == null || hasPostgresSqlParameters(ast)) return false;
  if (!diagnostics.every(({ code }) => code === 'unknown_input' || code === 'unsupported_sql'))
    return false;
  const names = new Set(inputs.flatMap(({ sqlName, aliases }) => [sqlName, ...(aliases ?? [])]));
  return !referencesPreparedInput(ast, names);
}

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
    const { response, prepared, ast } = await this.compilation.prepare(input, context);
    if (response.status !== 'valid')
      throw new CanvasModelSqlUnavailableError(
        canExecuteWorkspaceSql(response.diagnostics, ast, prepared.source.inputs)
          ? 'workspace_sql_required'
          : 'invalid_model',
        response.diagnostics
      );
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
