/**
 * Owned concern: prepare the revision-bound DBT bundle and execution target.
 * @baseline ADR-0018: Behavioral preparation remains application-owned.
 * @decision Resolve DBT capability, source, connection and bundle in this provider module.
 * @consequence The Run coordinator does not depend on DBT contracts or services.
 * @version 1.0.0
 */
import {
  DBT_STEP_REQUIRED_CAPABILITY,
  KNOWN_STEP_KINDS,
  PostgresCredentialRefSchema,
  RUN_REJECTIONS,
  collectRequiredCapabilitiesForSteps,
  isDbtUnitTestId,
  type ExecutionPlan,
  type IStepTypeRegistry,
  type RunExecutionRejection,
} from '@dvt/contracts';

import type {
  IDbtExecutionConnectionBindingVerifier,
  IDbtExecutionTargetResolver,
} from '../../ports/dbtExecutionTarget.js';
import type {
  DbtProjectBundleBuildResult,
  IDbtProjectBundleBuilder,
} from '../../ports/dbtProjectBundle.js';
import type {
  IRunExecutionContextPreparer,
  PreparedRunPluginContext,
  RunExecutionContextPreparation,
} from '../../ports/runExecutionContextPreparer.js';
import type { IWarehouseConnectionCatalog } from '../../ports/warehouseSourceImport.js';
import { resolveDbtExecutionConnectionBinding } from '../dbtExecutionConnectionBinding.js';
import {
  resolveDbtPlanExecutionBinding,
  type DbtPlanExecutionBinding,
} from '../dbtPlanExecutionBinding.js';

type BoundTarget = DbtPlanExecutionBinding & { sampleCredentialRef?: string };
function isDataTest(step: ExecutionPlan['steps'][number]): boolean {
  return step.kind === KNOWN_STEP_KINDS.DBT_TEST && !isDbtUnitTestId(step.stepId);
}

function bindTestConnection(
  source: Extract<DbtPlanExecutionBinding, { ok: true }>,
  plan: ExecutionPlan,
  credentialRef: string
): BoundTarget {
  if (!source.expectedContentSetSha256 || !plan.steps.some(isDataTest)) return source;
  const alias = PostgresCredentialRefSchema.safeParse(credentialRef);
  return alias.success ? { ...source, sampleCredentialRef: alias.data } : source;
}
export class DbtRunExecutionContextPreparer implements IRunExecutionContextPreparer {
  public readonly contextKey = 'dbt';

  public constructor(
    private readonly deps: {
      readonly bundleBuilder: IDbtProjectBundleBuilder;
      readonly executionTargetResolver: IDbtExecutionTargetResolver;
      readonly executionConnectionBindingVerifier: IDbtExecutionConnectionBindingVerifier;
      readonly stepTypeRegistry: IStepTypeRegistry;
      readonly warehouseConnectionCatalog: IWarehouseConnectionCatalog;
    }
  ) {}

  public isRequired(plan: ExecutionPlan): boolean {
    return collectRequiredCapabilitiesForSteps(this.deps.stepTypeRegistry, plan.steps).includes(
      DBT_STEP_REQUIRED_CAPABILITY
    );
  }

  public async prepare(input: RunExecutionContextPreparation): Promise<PreparedRunPluginContext> {
    const source = await this.resolvePlanBinding(input);
    if (!source.ok) return source;
    const bundle = await this.deps.bundleBuilder.build({
      scope: input.scope,
      projectRoot: source.projectRoot,
      ...(source.expectedContentSetSha256 === undefined
        ? {}
        : { expectedContentSetSha256: source.expectedContentSetSha256 }),
    });
    if (!bundle.ok) return { ok: false, ...BUNDLE_REJECTIONS[bundle.reason] };
    return {
      ok: true,
      context: {
        projectBundleRef: bundle.projectBundleRef,
        targetProfile: source.targetProfile,
        credentialRef: source.credentialRef,
        ...(source.sampleCredentialRef === undefined
          ? {}
          : {
              sampleCredentialRef: source.sampleCredentialRef,
              sampleConnectionId: source.connectionRef.connectionId,
            }),
        ...(source.dbtVariablesJson === undefined
          ? {}
          : { dbtVariablesJson: source.dbtVariablesJson }),
      },
    };
  }

  private async resolvePlanBinding(input: RunExecutionContextPreparation): Promise<BoundTarget> {
    const target = this.deps.executionTargetResolver.resolve();
    const plan = { plan: input.plan, targetAdapter: input.targetAdapter };
    if (target?.provider !== input.targetAdapter) {
      return resolveDbtPlanExecutionBinding({ ...plan, executionTarget: target });
    }

    const binding = await resolveDbtExecutionConnectionBinding({
      catalog: this.deps.warehouseConnectionCatalog,
      verifier: this.deps.executionConnectionBindingVerifier,
      scope: input.scope,
      target,
    });
    const source = resolveDbtPlanExecutionBinding({
      ...plan,
      executionTarget: binding.kind === 'verified' ? binding.target : target,
    });
    if (!source.ok) return source;
    if (binding.kind !== 'verified') return { ok: false, ...CONNECTION_REJECTIONS[binding.kind] };
    return bindTestConnection(source, input.plan, binding.credentialRef);
  }
}

const CONNECTION_REJECTIONS = {
  missing: RUN_REJECTIONS.dbtConnectionNotFound,
  invalid: RUN_REJECTIONS.dbtConnectionInvalid,
  profile_mismatch: RUN_REJECTIONS.dbtProfileMismatch,
  ambiguous: RUN_REJECTIONS.dbtTargetChanged,
} as const;

const BUNDLE_REJECTIONS = {
  artifact_store_unavailable: RUN_REJECTIONS.bundleStoreUnavailable,
  artifact_store_unsupported: RUN_REJECTIONS.bundleStoreUnsupported,
  project_unavailable: RUN_REJECTIONS.projectUnavailable,
  project_unreadable: RUN_REJECTIONS.projectUnreadable,
  revision_mismatch: RUN_REJECTIONS.projectRevisionMismatch,
} satisfies Record<
  Extract<DbtProjectBundleBuildResult, { ok: false }>['reason'],
  RunExecutionRejection
>;
