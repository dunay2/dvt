/**
 * Owned concern: admit a derived SQL presentation using current authorized native evidence.
 * Reason: inspection must not change shared projection, publication bytes or execution semantics.
 * Corner cases: denied/incomplete evidence and whole-candidate barriers retain the original.
 */
import { PostgresPlanComparisonSchema } from '@dvt/contracts';
import type {
  ConnectionRef,
  TransformSqlPresentation,
  PostgresTargetPlan,
  WorkspaceGraphDraftScope,
} from '@dvt/contracts';
import {
  renderPostgresAst,
  simplifyGeneratedPostgresSqlAst,
  simplifyPostgresSqlAst,
  type PostgresAstNode,
  type PostgresSqlSimplificationResult,
} from '@dvt/postgres-projection';

import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import type {
  IPostgresSqlPresentationEvidenceReader,
  SqlPresentationRelation,
} from '../ports/postgresSqlPresentationEvidence.js';
import type { IWarehouseConnectionCatalog } from '../ports/warehouseSourceImport.js';

import { admitPostgresSqlPresentationViews } from './admitPostgresSqlPresentationViews.js';
import type { AuthorizeCommandScopeService } from './authorizeCommandScopeService.js';
import { collectPostgresSqlPresentationRelations } from './collectPostgresSqlPresentationRelations.js';
import {
  canReadPostgresInspection,
  resolvePostgresInspectionBinding,
  type PostgresInspectionBinding,
} from './resolvePostgresInspectionBinding.js';
import type { ValidatePostgresTransformSqlUseCase } from './validatePostgresTransformSqlUseCase.js';

type PresentationInput = Readonly<{
  scope: WorkspaceGraphDraftScope;
  connectionRef: ConnectionRef;
  ast: PostgresAstNode;
  sql: string;
  generatedFromSubstrait?: boolean;
  comparePlans?: boolean;
}>;
type Evidence = NonNullable<Awaited<ReturnType<IPostgresSqlPresentationEvidenceReader['read']>>>;
type NativeEvidence = PostgresInspectionBinding & {
  evidence: Evidence;
  relations: readonly SqlPresentationRelation[];
};
type OpaqueView = Readonly<{ opaqueView: Evidence }>;
type ViewProjection = Extract<TransformSqlPresentation, { status: 'view_projection' }>;
type PreparedSql = Readonly<{
  observed: PostgresInspectionBinding;
  steps: PostgresSqlSimplificationResult['steps'];
  readable: string | undefined;
}>;
type EvidenceResult = NativeEvidence | { code: string };
type Retained = Extract<TransformSqlPresentation, { status: 'retained' }>;

export class ProjectCanvasSqlPresentation {
  constructor(
    private readonly deps: Readonly<{
      authorizer: Pick<AuthorizeCommandScopeService, 'authorize'>;
      catalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>;
      reader: IPostgresSqlPresentationEvidenceReader;
      validator: Pick<ValidatePostgresTransformSqlUseCase, 'execute'>;
    }>
  ) {}

  async execute(
    input: PresentationInput,
    context: AuthorizedExecutionContext
  ): Promise<TransformSqlPresentation> {
    const prepared = await this.assess(input, context);
    if ('opaqueView' in prepared) return presentViewColumns(input, prepared.opaqueView);
    if ('status' in prepared) return prepared;
    return this.preflight(input, prepared);
  }

  async prepare(
    input: PresentationInput,
    context: AuthorizedExecutionContext
  ): Promise<PreparedSql | Retained> {
    const prepared = await this.assess(input, context);
    return 'opaqueView' in prepared ? retained('view_definition_unsupported') : prepared;
  }

  private async assess(
    input: PresentationInput,
    context: AuthorizedExecutionContext
  ): Promise<PreparedSql | Retained | OpaqueView> {
    if (!(await this.canReadEvidence(input.scope, context)))
      return retained('metadata_permission_denied');
    const observed = await this.readEvidence(input);
    if ('code' in observed) return retained(observed.code);
    const admission = await admitPostgresSqlPresentationViews(observed.evidence);
    if (admission === 'invalid') return retained('view_definition_unsupported');
    if (admission === 'opaque') return selectOpaqueView(observed);
    const result = rewrite(input, observed.evidence);
    if ('status' in result) return result;
    const readable = result.steps.length ? await renderPostgresAst(result.ast) : undefined;
    return {
      observed: { credentialRef: observed.credentialRef, database: observed.database },
      steps: result.steps,
      readable,
    };
  }

  private async preflight(
    input: PresentationInput,
    { observed, steps, readable }: PreparedSql
  ): Promise<TransformSqlPresentation> {
    const comparison = planComparison(input, observed, readable);
    const validation = await this.deps.validator.execute({
      ...(comparison ? { comparison } : {}),
      scope: input.scope,
      connectionRef: input.connectionRef,
      sql: input.sql,
    });
    if (validation.status !== 'valid') return retained('native_validation_failed');
    if (readable === undefined) return { status: 'unchanged', sql: input.sql, steps: [] };
    const rewritten = { status: 'rewritten' as const, sql: readable, steps: [...steps] };
    if (!comparison) return rewritten;
    return attachObservedComparison(input, rewritten, validation.observation);
  }

  async canReadEvidence(
    scope: WorkspaceGraphDraftScope,
    context: AuthorizedExecutionContext
  ): Promise<boolean> {
    return canReadPostgresInspection(this.deps.authorizer, scope, context);
  }

  private async readEvidence(input: PresentationInput): Promise<EvidenceResult> {
    const relations = collectPostgresSqlPresentationRelations(input.ast);
    if (relations === null) return { code: 'relation_resolution_unavailable' };
    const binding = await resolvePostgresInspectionBinding(
      this.deps.catalog,
      input.scope,
      input.connectionRef
    );
    if (!binding) return { code: 'metadata_unavailable' };
    const evidence = await this.deps.reader.read({ ...binding, relations });
    return evidence === null
      ? { code: 'metadata_unavailable' }
      : { evidence, relations, ...binding };
  }
}

function selectOpaqueView({ evidence, relations }: NativeEvidence): OpaqueView | Retained {
  const [source] = relations;
  const matches = evidence.viewDefinitions?.some(
    (view) => view.schema === source?.schema && view.table === source.table
  );
  return relations.length === 1 && matches
    ? { opaqueView: evidence }
    : retained('view_definition_unsupported');
}

function isFusion(
  step: PostgresSqlSimplificationResult['steps'][number]
): step is ViewProjection['steps'][number] {
  return step.rule === 'SQLREAD1.PROJECTION_FUSION';
}

/** A display proof never enters preflight or becomes a variant for an EXPLAIN request. */
async function presentViewColumns(
  input: PresentationInput,
  evidence: Evidence
): Promise<ViewProjection | Retained> {
  const blocked = retained('view_definition_unsupported');
  if (!input.generatedFromSubstrait || input.comparePlans) return blocked;
  const result = rewrite(input, evidence, 'view_projection');
  if ('status' in result || !result.steps.every(isFusion)) return blocked;
  const sql = result.steps.length ? await renderPostgresAst(result.ast) : input.sql;
  return { status: 'view_projection', sql, steps: [...result.steps] };
}

function planComparison(
  input: PresentationInput,
  binding: PreparedSql['observed'],
  readable: string | undefined
) {
  return input.comparePlans && readable ? { ...binding, sql: readable } : undefined;
}

function rewrite(
  input: PresentationInput,
  evidence: Evidence,
  profile: 'standard' | 'view_projection' = 'standard'
): PostgresSqlSimplificationResult | Retained {
  try {
    const result = input.generatedFromSubstrait
      ? simplifyGeneratedPostgresSqlAst(input.ast, evidence, profile)
      : simplifyPostgresSqlAst(input.ast, evidence);
    return result.retained === undefined
      ? result
      : retained(result.retained.code, result.retained.path);
  } catch (error) {
    if (error instanceof RangeError) return retained('resolution_limit');
    throw error;
  }
}

function retained(code: string, path = '$'): Retained {
  return { status: 'retained', diagnostic: { code, path } };
}

function attachObservedComparison(
  input: PresentationInput,
  rewritten: Extract<TransformSqlPresentation, { status: 'rewritten' }>,
  observation: PostgresTargetPlan | undefined
): TransformSqlPresentation {
  if (!observation?.readable) return retained('native_validation_failed');
  return {
    ...rewritten,
    comparison: PostgresPlanComparisonSchema.parse({
      ...observation,
      scope: input.scope,
      connectionRef: input.connectionRef,
    }),
  };
}
