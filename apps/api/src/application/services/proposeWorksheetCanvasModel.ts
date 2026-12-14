/** Prepare a complete graph-native SQL Model without a preliminary or parallel write. */
import {
  ModelSqlContextResponseSchema,
  ModelSqlCompilationRequestSchema,
  WorksheetCanvasModelProposalSchema,
  WorksheetCanvasModelRequestSchema,
  type ModelSqlDiagnostic,
  type WorksheetCanvasModelRequest,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import {
  CanvasModelSqlUnavailableError,
  type PreparedCanvasModelSqlContext,
} from '../ports/canvasModelSql.js';
import type { IWorksheetCanvasModelQuery } from '../ports/worksheetCanvasModel.js';

import { resolveWorksheetExecutionConnection } from './canvasLiteralModelConnection.js';
import { compilePreparedCanvasSql } from './compileCanvasModelSqlQuery.js';
import { projectCompiledCanvasSql } from './prepareCanvasSqlDraftProjection.js';
import type { ResolveCanvasModelSqlInputs } from './resolveCanvasModelSqlInputs.js';
import {
  authorizeProposal,
  readProposalDraft,
  assertProposalRevision,
  type ProposalAuthority,
} from './worksheetCanvasModelAuthority.js';
import {
  appendWorksheetSource,
  appendWorksheetVirtualTarget,
  completeWorksheetDraft,
} from './worksheetCanvasModelDraft.js';
import {
  resolveWorksheetCatalogRelation,
  verifyWorksheetConnection,
  worksheetScope,
  type WorksheetInputDependencies,
} from './worksheetCanvasModelInputs.js';
import { verifyWorksheetModels } from './worksheetCanvasModelProducers.js';
import { inspectWorksheetModelSql } from './worksheetCanvasModelSql.js';
import { bindWorksheetModelSql } from './worksheetCanvasModelSqlBindings.js';
import { worksheetSourceDiagnostic } from './worksheetDiagnosticSource.js';

type Dependencies = WorksheetInputDependencies &
  ProposalAuthority &
  Readonly<{
    inputs: Pick<ResolveCanvasModelSqlInputs, 'execute'>;
  }>;

function preparedContext(
  input: WorksheetCanvasModelRequest,
  resolved: Awaited<ReturnType<ResolveCanvasModelSqlInputs['execute']>>
): PreparedCanvasModelSqlContext {
  const identity = {
    canvasId: input.canvasId,
    transformNodeId: input.modelId,
    draftRevision: input.expectedRevision,
  };
  const response = ModelSqlContextResponseSchema.parse({
    ...identity,
    schemaVersion: 'canvas-model-sql-context.v1',
    contextSha256: sha256HexUtf8(
      jcsCanonicalize({
        ...identity,
        connectionRef: resolved.connectionRef,
        inputs: resolved.inputs,
        provenance: resolved.provenance,
        dependencies: resolved.dependencyDigests,
      })
    ),
    connectionRef: resolved.connectionRef,
    semanticPlanSha256: null,
    sql: null,
    inputs: resolved.inputs.map((publication) => ({
      nodeId: publication.input.nodeId,
      name: publication.name,
      sqlName: publication.input.sqlName,
      columns: publication.columns,
    })),
    diagnostics: [],
  });
  return {
    response,
    source: resolved.source,
    graph: resolved.graph,
    externalProjections: resolved.externalProjections,
    sourceRefs: resolved.sourceRefs,
    modelRefs: resolved.modelRefs,
  };
}

function assertResolvedProvenance(
  models: Awaited<ReturnType<typeof verifyWorksheetModels>>['models'],
  resolved: Awaited<ReturnType<ResolveCanvasModelSqlInputs['execute']>>
) {
  for (const model of models) {
    if (model.fileRevision == null) continue;
    const provenance = resolved.modelRefs.get(model.nodeId);
    if (provenance == null) throw new CanvasModelSqlUnavailableError('stale_context');
    const actual = {
      contentSetSha256: provenance.contentSetSha256,
      analysisSha256: provenance.analysisSha256,
    };
    if (jcsCanonicalize(actual) !== jcsCanonicalize(model.fileRevision))
      throw new CanvasModelSqlUnavailableError('stale_context');
  }
}

async function prepareVirtualProposal(
  deps: Dependencies,
  input: WorksheetCanvasModelRequest,
  context: AuthorizedExecutionContext,
  original: WorkspaceGraphAuthoringDraft
) {
  const connection = await verifyWorksheetConnection(deps, input, context);
  const verified = await verifyWorksheetModels(deps, input, original, context);
  const { models } = verified;
  const parsed = await inspectWorksheetModelSql(input.sql, models);
  let draft = verified.draft;
  const physical = new Map<string, string>();
  for (const relation of parsed.relations) {
    const source = await resolveWorksheetCatalogRelation({
      deps,
      input,
      relation,
      database: connection.database,
      context,
    });
    const addition = appendWorksheetSource(draft, source, input);
    draft = addition.draft;
    physical.set(relation.key, addition.nodeId);
  }
  const candidate = appendWorksheetVirtualTarget(draft, input, [
    ...physical.values(),
    ...models.map((model) => model.nodeId),
  ]);
  const resolved = await deps.inputs.execute(
    candidate,
    input.modelId,
    input.expectedRevision,
    context
  );
  assertResolvedProvenance(models, resolved);
  const execution = resolveWorksheetExecutionConnection(
    resolved,
    input,
    physical.size + models.length
  );
  const prepared = preparedContext(input, execution);
  const namespace = new Map(resolved.source.inputs.map((input) => [input.nodeId, input.sqlName]));
  const bindSql = () =>
    bindWorksheetModelSql(
      parsed,
      new Map([...physical].map(([key, nodeId]) => [key, namespace.get(nodeId)!])),
      new Map(models.map((model) => [model.alias, namespace.get(model.nodeId)!]))
    );
  return { candidate, prepared, bindSql, original: { sql: input.sql, ast: parsed.ast } };
}

function worksheetProposalIdentity(
  input: WorksheetCanvasModelRequest,
  scope: ReturnType<typeof worksheetScope>,
  contextSha256?: string
) {
  return {
    schemaVersion: 'worksheet-canvas-model-proposal.v1' as const,
    scope,
    canvasId: input.canvasId,
    expectedRevision: input.expectedRevision,
    modelId: input.modelId,
    name: input.name,
    connectionRef: input.connectionRef,
    sqlSha256: sha256HexUtf8(input.sql),
    contextSha256,
  };
}

async function verifyProposalContext(
  deps: Dependencies,
  input: WorksheetCanvasModelRequest,
  prepared: PreparedCanvasModelSqlContext,
  scope: ReturnType<typeof worksheetScope>
) {
  if (input.verifyContextSha256 !== prepared.response.contextSha256)
    throw new CanvasModelSqlUnavailableError('stale_context');
  await assertProposalRevision(deps, input, scope);
  return WorksheetCanvasModelProposalSchema.parse({
    ...worksheetProposalIdentity(input, scope, prepared.response.contextSha256),
    status: 'current',
  });
}

function worksheetCompilationDiagnostics(
  error: unknown,
  sourceUnchanged: boolean
): readonly ModelSqlDiagnostic[] {
  if (!(error instanceof CanvasModelSqlUnavailableError) || error.diagnostics.length === 0)
    throw error;
  if (sourceUnchanged) return error.diagnostics;
  // The compiler saw the bound SQL, so its positions cannot locate the original worksheet text.
  return error.diagnostics.map(
    ({ startOffset: _start, endOffset: _end, ...diagnostic }) => diagnostic
  );
}

async function projectWorksheetSql(
  compiled: Awaited<ReturnType<typeof compilePreparedCanvasSql>>,
  original: Parameters<typeof worksheetSourceDiagnostic>[1],
  sql: string
) {
  const { ast, response } = compiled;
  if (response.status === 'invalid' && ast)
    return {
      diagnostics: response.diagnostics.map((d) =>
        worksheetSourceDiagnostic(d, original, { ast, sql })
      ),
    };
  return projectCompiledCanvasSql(compiled);
}

export class ProposeWorksheetCanvasModel implements IWorksheetCanvasModelQuery {
  public constructor(private readonly deps: Dependencies) {}

  public async execute(request: WorksheetCanvasModelRequest, context: AuthorizedExecutionContext) {
    const input = WorksheetCanvasModelRequestSchema.parse(request);
    const scope = await authorizeProposal(this.deps, context, input);
    const draft = await readProposalDraft(this.deps, input, context);
    const preparation = await prepareVirtualProposal(this.deps, input, context, draft).catch(
      (error: unknown) => {
        if (input.verifyContextSha256 !== undefined) throw error;
        return { diagnostics: worksheetCompilationDiagnostics(error, true) };
      }
    );
    if ('diagnostics' in preparation) {
      await assertProposalRevision(this.deps, input, scope);
      return WorksheetCanvasModelProposalSchema.parse({
        ...worksheetProposalIdentity(input, scope),
        status: 'invalid',
        diagnostics: preparation.diagnostics,
      });
    }
    const { candidate, prepared, bindSql } = preparation;
    if (input.verifyContextSha256 !== undefined)
      return verifyProposalContext(this.deps, input, prepared, scope);
    const sql = await bindSql();
    const compilationInput = ModelSqlCompilationRequestSchema.parse({
      canvasId: input.canvasId,
      transformNodeId: input.modelId,
      draftRevision: input.expectedRevision,
      contextSha256: prepared.response.contextSha256,
      sql,
    });
    const projected = await compilePreparedCanvasSql(compilationInput, prepared)
      .then((compiled) => projectWorksheetSql(compiled, preparation.original, sql))
      .catch((error: unknown) => ({
        diagnostics: worksheetCompilationDiagnostics(error, sql === input.sql),
      }));
    await assertProposalRevision(this.deps, input, scope);
    const identity = worksheetProposalIdentity(input, scope, prepared.response.contextSha256);
    if ('diagnostics' in projected)
      return WorksheetCanvasModelProposalSchema.parse({
        ...identity,
        status: 'invalid',
        diagnostics: projected.diagnostics,
      });
    const body = {
      ...identity,
      status: 'valid' as const,
      draft: completeWorksheetDraft(candidate, input, projected.response),
      columns: projected.response.columns,
    };
    return WorksheetCanvasModelProposalSchema.parse({
      ...body,
      proposalSha256: sha256HexUtf8(jcsCanonicalize(body)),
    });
  }
}
