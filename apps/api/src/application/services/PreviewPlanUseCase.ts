/**
 * Owned concern: compile preview requests from canonical execution selection
 * through planner-owned selected-closure resolution without widening to the
 * whole protected draft.
 */
import type {
  IPlanStoreReader,
  IStoredPlanArtifactReader,
  IStoredPlanArtifactWriter,
} from '@dvt/artifacts';
import type {
  DbtModelPreviewSql,
  DbtModelSqlSelection,
  DvtProtectedWorkspaceGraphProvenance,
  ExecutionPlan,
  ExecutionSelection,
  GenericGraphSourceV1,
  IPlanner,
  PlanRecord,
  PlanRef,
  PlannerPolicyClassSet,
  PlannerSelection,
  NonDvtPlanPreviewProvenance,
  PlanPreviewSelectionRejection,
  RunParameterOverride,
} from '@dvt/contracts';

import type { AuthorizedCommandExecutionContext } from '../ports/authContract.js';

import { bindDbtInvocationPlan, hasSubmittedDbtInvocation } from './dbt/dbtRunParameterBinding.js';
import { resolveAuthorizedPlannerInputEnvelope } from './resolveAuthorizedPlannerInputEnvelope.js';
import { ResolveAuthorizedPreviewSelectionService } from './resolveAuthorizedPreviewSelection.js';
import {
  StoredPlanAdmissionCoordinator,
  type StoredPlanAdmissionResult,
} from './StoredPlanAdmissionCoordinator.js';
import type { StoredPlanExecutabilityValidator } from './StoredPlanExecutabilityValidator.js';

type PreviewPlanCommandCommon = {
  readonly targetAdapter: string;
  readonly selection: ExecutionSelection;
  readonly observability?: ExecutionPlan['observability'];
};

export type PreviewPlanCommand =
  | (PreviewPlanCommandCommon & {
      readonly provenance: DvtProtectedWorkspaceGraphProvenance;
      readonly graphSource?: never;
    })
  | (PreviewPlanCommandCommon & {
      readonly graphSource: GenericGraphSourceV1;
      readonly provenance?: NonDvtPlanPreviewProvenance;
      readonly inspectDbtModel?: DbtModelSqlSelection;
      readonly parameterOverrides?: readonly RunParameterOverride[];
    });

function previewPolicies(
  provenance: PreviewPlanCommand['provenance']
): PlannerPolicyClassSet | undefined {
  if (provenance?.kind === 'dvt-protected-workspace-graph') {
    return { concurrency: { kind: 'sequential' } };
  }
  return undefined;
}

function previewSelectionInput(command: PreviewPlanCommand) {
  if (command.graphSource === undefined) {
    return { selection: command.selection, provenance: command.provenance };
  }
  return {
    selection: command.selection,
    graphSource: command.graphSource,
    ...(command.provenance === undefined ? {} : { provenance: command.provenance }),
    ...(command.inspectDbtModel && { inspectDbtModel: command.inspectDbtModel }),
    ...(command.parameterOverrides === undefined
      ? {}
      : { parameterOverrides: command.parameterOverrides }),
  };
}

export const PREVIEW_PLAN_RESULT_KIND = {
  accepted: 'accepted',
  selectionRejected: 'selection-rejected',
  planInvalid: 'plan-invalid',
} as const;

export type PreviewPlanUseCaseResult =
  | {
      readonly kind: typeof PREVIEW_PLAN_RESULT_KIND.accepted;
      readonly dbtModelSql?: DbtModelPreviewSql;
      readonly plan: ExecutionPlan;
      readonly planRef: PlanRef;
      readonly planRecord: PlanRecord;
    }
  | {
      readonly kind: typeof PREVIEW_PLAN_RESULT_KIND.selectionRejected;
      readonly rejection: PlanPreviewSelectionRejection;
    }
  | {
      readonly kind: typeof PREVIEW_PLAN_RESULT_KIND.planInvalid;
      readonly plan: ExecutionPlan;
      readonly planRef: PlanRef;
      readonly planRecord: PlanRecord;
      readonly validation: Extract<
        StoredPlanAdmissionResult['validation'],
        { readonly status: 'ERROR' }
      >;
    };

function planForAdmission(
  build: Awaited<ReturnType<IPlanner['buildPlan']>>,
  provenance: PreviewPlanCommand['provenance'],
  variables: string | undefined
): Awaited<ReturnType<IPlanner['buildPlan']>> {
  if (provenance?.kind !== 'dbt-project-files') return build;
  return { ...build, plan: bindDbtInvocationPlan(build.plan, provenance, variables) };
}

export class PreviewPlanUseCase {
  private readonly planAdmission: StoredPlanAdmissionCoordinator;

  public constructor(
    private readonly deps: {
      readonly planner: IPlanner;
      readonly planStore: IStoredPlanArtifactWriter &
        Pick<IStoredPlanArtifactReader, 'getStoredPlanValidationRecord'> &
        Pick<IPlanStoreReader, 'getPlanRecordByRef'>;
      readonly planValidator: Pick<StoredPlanExecutabilityValidator, 'materializeAndValidatePlan'>;
      readonly previewSelectionResolver: ResolveAuthorizedPreviewSelectionService;
    }
  ) {
    this.planAdmission = new StoredPlanAdmissionCoordinator({
      planStore: deps.planStore,
      validator: deps.planValidator,
    });
  }

  public async execute(
    command: PreviewPlanCommand,
    context: AuthorizedCommandExecutionContext
  ): Promise<PreviewPlanUseCaseResult> {
    if (hasSubmittedDbtInvocation(command)) {
      return {
        kind: PREVIEW_PLAN_RESULT_KIND.selectionRejected,
        rejection: {
          code: 'REJECTED',
          cause: 'dbt_project_parameters_invalid',
          reason: 'Invocation evidence is produced by native dbt Preview.',
        },
      };
    }
    const previewSelection = await this.deps.previewSelectionResolver.execute(
      previewSelectionInput(command),
      context
    );
    if (!previewSelection.ok) {
      return {
        kind: PREVIEW_PLAN_RESULT_KIND.selectionRejected,
        rejection: previewSelection.rejection,
      };
    }

    const plannerInputSeed = {
      graphSource: previewSelection.value.graphSource,
      policies: previewPolicies(command.provenance),
      selection: {
        selectedNodeIds: previewSelection.value.nodeIds,
      } satisfies PlannerSelection,
      decisionScope: {
        nodeIds: previewSelection.value.decisionScopeNodeIds,
        requestedRootNodeIds: previewSelection.value.requestedRootNodeIds,
      },
      ...(command.observability === undefined ? {} : { observability: command.observability }),
    };

    const plannerInput = resolveAuthorizedPlannerInputEnvelope(plannerInputSeed, context);

    const buildResult = await this.deps.planner.buildPlan(plannerInput);
    const compiled = planForAdmission(
      buildResult,
      command.provenance,
      previewSelection.value.dbtVariablesJson
    );
    const admission = await this.planAdmission.admit(compiled, command.targetAdapter);

    if (!admission.accepted) {
      return {
        kind: PREVIEW_PLAN_RESULT_KIND.planInvalid,
        plan: admission.materialized?.plan ?? compiled.plan,
        planRef: admission.planRef,
        planRecord: admission.planRecord,
        validation: admission.validation,
      };
    }

    return {
      kind: PREVIEW_PLAN_RESULT_KIND.accepted,
      ...(previewSelection.value.dbtModelSql && {
        dbtModelSql: previewSelection.value.dbtModelSql,
      }),
      plan: admission.materialized.plan,
      planRef: admission.planRef,
      planRecord: admission.planRecord,
    };
  }
}
