/** Owned concern: project the admitted file or Git authority of one retained Run plan. */
import {
  isSha256HexString,
  parseExecutionPlan,
  PLAN_PREVIEW_PROVENANCE_KIND,
  StoredPlanPreviewProvenanceSchema,
  type ExecutionPlan,
  type PlanOwnership,
  type PlanRecord,
  type RunAuthoringProvenance,
  type RunProvenanceChain,
} from '@dvt/contracts';

import type { RunModelSelection } from '../ports/runtime.js';

import {
  readPostgresPublicationPlan,
  type PostgresPublicationPlan,
} from './postgres/projectDvtPostgresPlanSummary.js';
import { projectDbtRunModels, projectDraftRunModels, sameScope } from './runModelSelection.js';

type RunSource = Readonly<{
  postgres?: PostgresPublicationPlan | undefined;
  authoring?: RunAuthoringProvenance;
  modelSelection?: RunModelSelection | undefined;
}>;

export function projectRunPlanSource(plan: ExecutionPlan, scope: PlanOwnership): RunSource {
  if (!sameScope(scope, plan.metadata.ownership)) return {};
  const postgres = readPostgresPublicationPlan(plan);
  return { postgres, ...projectSource(plan, postgres) };
}
function projectSource(
  plan: ExecutionPlan,
  postgres: PostgresPublicationPlan | undefined
): RunSource {
  const source = plan.observability?.extra?.['planPreviewProvenance'];
  const parsed = StoredPlanPreviewProvenanceSchema.safeParse(source);
  if (!parsed.success) return {};
  const value = parsed.data;
  switch (value.kind) {
    case PLAN_PREVIEW_PROVENANCE_KIND.dbtProjectFiles:
      return {
        authoring: { dbtProjectContentSetSha256: value.contentSetSha256 },
        modelSelection: projectDbtRunModels(plan, value),
      };
    case PLAN_PREVIEW_PROVENANCE_KIND.dvtProtectedWorkspaceGraph:
      return { modelSelection: projectDraftRunModels(postgres?.workloads, value.canvasId) };
    case PLAN_PREVIEW_PROVENANCE_KIND.transformationGitArtifacts:
      return { authoring: { graphArtifact: value.graphArtifact, sqlArtifact: value.sqlArtifact } };
  }
}

function readRunPlan(record: PlanRecord): ExecutionPlan | undefined {
  try {
    const plan = parseExecutionPlan(JSON.parse(record.canonicalPlanJson));
    return plan.metadata.planId === record.planId ? plan : undefined;
  } catch {
    return undefined;
  }
}

type RunPlanEvidence = Readonly<{
  plan?: ExecutionPlan | undefined;
  postgres?: PostgresPublicationPlan | undefined;
  modelSelection?: RunModelSelection | undefined;
  provenance?: RunProvenanceChain;
}>;

export function projectRunPlanEvidence(record: PlanRecord | undefined): RunPlanEvidence {
  if (!record || !isSha256HexString(record.canonicalHash)) return {};
  const plan = readRunPlan(record);
  const { authoring, modelSelection, postgres } = plan ? projectRunPlanSource(plan, record) : {};
  return {
    plan,
    postgres,
    modelSelection,
    provenance: {
      persistedPlan: {
        planRecordId: record.planId,
        planVersion: record.planVersion,
        sourceRef: record.sourceRef,
        canonicalPlanSha256: record.canonicalHash,
      },
      ...(authoring && { authoring }),
    },
  };
}
