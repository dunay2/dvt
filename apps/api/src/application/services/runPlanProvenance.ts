/** Owned concern: project the admitted file or Git authority of one retained Run plan. */
import {
  isSha256HexString,
  parseExecutionPlan,
  PLAN_PREVIEW_PROVENANCE_KIND,
  RunGitArtifactRefSchema,
  StoredPlanPreviewProvenanceSchema,
  type ExecutionPlan,
  type PlanOwnership,
  type PlanRecord,
  type RunAuthoringProvenance,
  type RunProvenanceChain,
} from '@dvt/contracts';

import type { RunModelSelection } from '../ports/runtime.js';

import { projectDbtRunModels, projectDraftRunModels, sameScope } from './runModelSelection.js';

type RunSource = Readonly<{
  authoring?: RunAuthoringProvenance;
  modelSelection?: RunModelSelection | undefined;
}>;

/** Pre-discriminator Git records may carry just one reference. Never reinterpret typed records. */
function isLegacyGitSource(
  value: unknown
): value is { graphArtifact?: unknown; sqlArtifact?: unknown } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return Object.keys(value).every((key) => key === 'graphArtifact' || key === 'sqlArtifact');
}

function legacyGitSource(value: unknown): RunSource {
  if (!isLegacyGitSource(value)) return {};
  const graphArtifact = RunGitArtifactRefSchema.safeParse(value.graphArtifact).data;
  const sqlArtifact = RunGitArtifactRefSchema.safeParse(value.sqlArtifact).data;
  if (!graphArtifact && !sqlArtifact) return {};
  return {
    authoring: { ...(graphArtifact && { graphArtifact }), ...(sqlArtifact && { sqlArtifact }) },
  };
}

export function projectRunPlanSource(plan: ExecutionPlan, scope: PlanOwnership): RunSource {
  if (!sameScope(scope, plan.metadata.ownership)) return {};
  const source = plan.observability?.extra?.['planPreviewProvenance'];
  const parsed = StoredPlanPreviewProvenanceSchema.safeParse(source);
  if (!parsed.success) return legacyGitSource(source);
  const value = parsed.data;
  switch (value.kind) {
    case PLAN_PREVIEW_PROVENANCE_KIND.dbtProjectFiles:
      return {
        authoring: { dbtProjectContentSetSha256: value.contentSetSha256 },
        modelSelection: projectDbtRunModels(plan, value),
      };
    case PLAN_PREVIEW_PROVENANCE_KIND.dvtProtectedWorkspaceGraph:
      return { modelSelection: projectDraftRunModels(plan, scope, value.canvasId) };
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
  modelSelection?: RunModelSelection | undefined;
  provenance?: RunProvenanceChain;
}>;

export function projectRunPlanEvidence(record: PlanRecord | undefined): RunPlanEvidence {
  if (!record || !isSha256HexString(record.canonicalHash)) return {};
  const plan = readRunPlan(record);
  const { authoring, modelSelection } = plan ? projectRunPlanSource(plan, record) : {};
  return {
    plan,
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
