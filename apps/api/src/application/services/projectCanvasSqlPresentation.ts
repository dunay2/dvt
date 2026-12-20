/**
 * Owned concern: admit a derived SQL presentation using current authorized native evidence.
 * Reason: inspection must not change shared projection, publication bytes or execution semantics.
 * Corner cases: denied/incomplete evidence and whole-candidate barriers retain the original.
 */
import { PostgresPlanComparisonSchema } from '@dvt/contracts';
import type {
  ConnectionRef,
  TransformSqlPresentation,
  WorkspaceGraphDraftScope,
} from '@dvt/contracts';
import {
  renderPostgresAst,
  simplifyGeneratedPostgresSqlAst,
  simplifyPostgresSqlAst,
  type PostgresAstNode,
  type PostgresSqlSimplificationResult,
} from '@dvt/postgres-projection';

import { AUTHORIZATION_ACTION } from '../ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import type { IPostgresSqlPresentationEvidenceReader } from '../ports/postgresSqlPresentationEvidence.js';
import type { IWarehouseConnectionCatalog } from '../ports/warehouseSourceImport.js';

import { admitPostgresSqlPresentationViews } from './admitPostgresSqlPresentationViews.js';
import type { AuthorizeCommandScopeService } from './authorizeCommandScopeService.js';
import { collectPostgresSqlPresentationRelations } from './collectPostgresSqlPresentationRelations.js';
import {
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
type NativeEvidence = PostgresInspectionBinding & { evidence: Evidence };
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
    const prepared = await this.prepare(input, context);
    if ('status' in prepared) return prepared;
    return this.preflight(input, prepared);
  }

  async prepare(
    input: PresentationInput,
    context: AuthorizedExecutionContext
  ): Promise<PreparedSql | Retained> {
    if (!(await this.canReadEvidence(input.scope, context)))
      return retained('metadata_permission_denied');
    const observed = await this.readEvidence(input);
    if ('code' in observed) return retained(observed.code);
    if (!(await admitPostgresSqlPresentationViews(observed.evidence)))
      return retained('unsupported_shape');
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
    if (!validation.observation?.readable) return retained('native_validation_failed');
    return {
      ...rewritten,
      comparison: PostgresPlanComparisonSchema.parse({
        ...validation.observation,
        scope: input.scope,
        connectionRef: input.connectionRef,
      }),
    };
  }

  async canReadEvidence(
    scope: WorkspaceGraphDraftScope,
    context: AuthorizedExecutionContext
  ): Promise<boolean> {
    const permission = await this.deps.authorizer.authorize(
      context.principal,
      { ...context.scope, action: AUTHORIZATION_ACTION.workspaceSourceImportView },
      context.requestId
    );
    if (!permission.ok) return false;
    const granted = permission.context.scope;
    if (granted.tenantId.value !== scope.tenantId) return false;
    if (granted.projectId?.value !== scope.projectId) return false;
    return granted.environmentId?.value === scope.environmentId;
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
    return evidence === null ? { code: 'metadata_unavailable' } : { evidence, ...binding };
  }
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
  evidence: Evidence
): PostgresSqlSimplificationResult | Retained {
  const simplify = input.generatedFromSubstrait
    ? simplifyGeneratedPostgresSqlAst
    : simplifyPostgresSqlAst;
  try {
    const result = simplify(input.ast, evidence);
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
