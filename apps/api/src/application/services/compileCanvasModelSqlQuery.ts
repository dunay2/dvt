/** Propose one complete canonical Model from SQL against the current authorized context. */
import {
  DVT_SUBSTRAIT_PROFILE_REF_V1,
  DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
  encodeDvtSubstraitPlanV1,
  MODEL_SQL_MAX_LENGTH,
  ModelSqlCompilationResponseSchema,
  type ModelSqlCompilationRequest,
  type ModelSqlContextResponse,
  type ModelSqlDiagnostic,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import {
  compileModelSqlSource,
  ModelSqlSourceError,
  postgresOutputType,
  type PostgresAstNode,
} from '@dvt/postgres-projection';
import {
  deriveSubstraitSchemas,
  isSchemaTypeNullable,
  type ProducerGraph,
} from '@dvt/substrait-analysis';

import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import {
  CanvasModelSqlUnavailableError,
  type ICanvasModelSqlContextQuery,
  type PreparedCanvasModelSqlContext,
} from '../ports/canvasModelSql.js';

import { parserDiagnostic, sourceDiagnostic } from './canvasModelSqlDiagnostics.js';
import { admitsSavedSqlBindings, missingSqlInputBindings } from './canvasModelSqlInputSelection.js';
import { hasUnchangedSqlReadType } from './canvasModelSqlReadSchema.js';
import {
  parsePostgresSelect,
  parsePostgresTransformSqlStructure,
} from './postgresTransformSqlPolicy.js';
import { savedSqlBuffer } from './projectCanvasModelSqlContextQuery.js';

function modelProposal(
  proposal: ReturnType<typeof compileModelSqlSource>,
  normalizedSql: string,
  graph: ProducerGraph
) {
  const { document, inputAdditions } = proposal;
  const { index, schemas } = deriveSubstraitSchemas(document);
  const schema = schemas.get(index.rootId)!;
  const fields = index.relations.get(index.rootId)!.fields;
  return {
    status: 'valid',
    normalizedSql,
    semanticDocument: {
      schemaVersion: DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
      profile: DVT_SUBSTRAIT_PROFILE_REF_V1,
      semanticPlan: encodeDvtSubstraitPlanV1(document.plan),
      sidecar: document.sidecar,
    },
    columns: schema.map((field, ordinal) => ({
      id: fields[ordinal]!.fieldId,
      name: fields[ordinal]!.displayName,
      dataType: postgresOutputType(field.type) ?? field.type.kind.case ?? null,
      nullable: isSchemaTypeNullable(field.type),
    })),
    inputAdditions: missingSqlInputBindings(graph, inputAdditions),
    diagnostics: [],
  };
}

function requireCurrentSqlContext(
  input: ModelSqlCompilationRequest,
  saved: ModelSqlContextResponse
) {
  if (saved.draftRevision !== input.draftRevision || saved.contextSha256 !== input.contextSha256)
    throw new CanvasModelSqlUnavailableError('stale_context');
}

function statementIdentity(ast: PostgresAstNode): string {
  return JSON.stringify(ast, (key, value: unknown) =>
    key === 'location' && typeof value === 'number' ? undefined : value
  );
}

async function reproducesProjection(
  sql: string,
  ast: PostgresAstNode,
  projection: string | null
): Promise<boolean> {
  if (projection == null) return false;
  if (projection === sql) return true;
  const stored = await parsePostgresSelect(projection);
  return stored.status === 'valid' && statementIdentity(stored.ast) === statementIdentity(ast);
}

async function retainedSqlProjection(
  { source, graph }: PreparedCanvasModelSqlContext,
  sql: string,
  ast: PostgresAstNode
): Promise<ReturnType<typeof compileModelSqlSource> | null> {
  const document = source.currentDocument;
  if (!document) return null;
  const projection = await savedSqlBuffer(source);
  if (!(await reproducesProjection(sql, ast, projection.sql))) return null;
  if (!admitsSavedSqlBindings(graph, document)) return null;
  if (!source.inputs.every(hasUnchangedSqlReadType)) return null;
  return { document, inputAdditions: [] };
}

export class CompileCanvasModelSqlQuery {
  public constructor(private readonly contextQuery: ICanvasModelSqlContextQuery) {}

  public async execute(input: ModelSqlCompilationRequest, context: AuthorizedExecutionContext) {
    return (await this.prepare(input, context)).response;
  }

  public async prepare(input: ModelSqlCompilationRequest, context: AuthorizedExecutionContext) {
    const prepared = await this.contextQuery.prepare(input, context);
    return compilePreparedCanvasSql(input, prepared);
  }
}

export async function compilePreparedCanvasSql(
  input: ModelSqlCompilationRequest,
  prepared: PreparedCanvasModelSqlContext
) {
  requireCurrentSqlContext(input, prepared.response);
  const identity = {
    schemaVersion: 'canvas-model-sql-compilation.v1' as const,
    canvasId: input.canvasId,
    transformNodeId: input.transformNodeId,
    draftRevision: input.draftRevision,
    contextSha256: input.contextSha256,
    sqlSha256: sha256HexUtf8(input.sql),
  };
  const invalid = (diagnostics: ModelSqlDiagnostic[], ast?: PostgresAstNode) => ({
    prepared,
    ast,
    response: ModelSqlCompilationResponseSchema.parse({
      ...identity,
      status: 'invalid',
      diagnostics,
    }),
  });
  const parsed = await parsePostgresTransformSqlStructure(input.sql);
  if (parsed.status === 'invalid') return invalid(parsed.diagnostics.map(parserDiagnostic));
  if (parsed.canonicalSql.length > MODEL_SQL_MAX_LENGTH)
    return invalid([
      {
        code: 'unsupported_sql',
        source: 'semantic',
        message: 'Normalized SQL exceeds the source buffer limit.',
      },
    ]);
  const valid = (proposal: ReturnType<typeof compileModelSqlSource>) => ({
    prepared,
    ast: parsed.ast,
    response: ModelSqlCompilationResponseSchema.parse({
      ...identity,
      ...modelProposal(proposal, parsed.canonicalSql, prepared.graph),
    }),
  });
  try {
    const retained = await retainedSqlProjection(prepared, input.sql, parsed.ast);
    return valid(retained ?? compileModelSqlSource(parsed.ast, prepared.source));
  } catch (error) {
    if (!(error instanceof ModelSqlSourceError)) throw error;
    return invalid([sourceDiagnostic(error, input.sql)], parsed.ast);
  }
}
