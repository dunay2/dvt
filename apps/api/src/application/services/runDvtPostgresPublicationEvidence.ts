/** Accept only persisted commits for the retained Run, attempt and admitted step. */
import {
  DvtPostgresPublicationEvidenceSchema,
  DvtPostgresPublicationsSchema,
  resolveDvtPostgresPublication,
  type DvtOperationalRunWorkloadV1,
  type DvtPostgresPublicationEvidence,
  type EventEnvelope,
  type PlanRef,
  type RunMetadata,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import { sameScope } from './runModelSelection.js';

type Receipt = DvtPostgresPublicationEvidence;
type Workload = DvtOperationalRunWorkloadV1;
type Attempt = Readonly<{
  metadata: RunMetadata;
  planRef: PlanRef;
}>;

function currentStep({ metadata }: Attempt, event: EventEnvelope): boolean {
  return (
    event.eventType === 'StepCompleted' &&
    event.runId === metadata.runId &&
    event.logicalAttemptId === metadata.logicalAttemptId &&
    event.planId === metadata.planId &&
    event.planVersion === metadata.planVersion &&
    sameScope(metadata, event)
  );
}

function matchesProjection(receipt: Receipt, workload: Workload): boolean {
  const { artifact, toolIdentity, schemaDigestSha256, profileId } = workload.targetProjection;
  const { storageUri, sha256, sizeBytes } = artifact;
  return (
    jcsCanonicalize(receipt.projection) ===
      jcsCanonicalize({
        profileId,
        toolIdentity,
        schemaDigestSha256,
        sqlArtifact: { storageUri, sha256, sizeBytes },
      }) && receipt.semanticPlanSha256 === workload.semantics[0]?.semanticPlanSha256
  );
}

function matchesStep(receipt: Receipt, workload: Workload): boolean {
  const { nodeId, target } = resolveDvtPostgresPublication(workload);
  const { schema, relation, connectionRef } = target;
  return (
    receipt.publication.nodeId === nodeId &&
    receipt.workloadSha256 === sha256HexUtf8(jcsCanonicalize(workload)) &&
    jcsCanonicalize(receipt.target) === jcsCanonicalize({ schema, relation, connectionRef }) &&
    matchesProjection(receipt, workload)
  );
}

function samePlan(receipt: Receipt, ref: PlanRef): boolean {
  return (
    receipt.plan.planId === ref.planId &&
    receipt.plan.planVersion === ref.planVersion &&
    receipt.plan.sha256 === ref.sha256
  );
}

function readReceipt(attempt: Attempt, event: EventEnvelope): Receipt | undefined {
  if (!currentStep(attempt, event)) return undefined;
  const receipt = DvtPostgresPublicationEvidenceSchema.safeParse(
    event.payload?.['resultEvidence']
  ).data;
  if (!receipt || receipt.publication.nodeId !== event.stepId) return undefined;
  if (receipt.environmentId !== event.environmentId || !samePlan(receipt, attempt.planRef))
    return undefined;
  return receipt;
}

export function confirmedPostgresPublications(
  attempt: Attempt,
  workloads: readonly Workload[],
  events: readonly EventEnvelope[]
): readonly Receipt[] | undefined {
  const { metadata, planRef } = attempt;
  if (metadata.planId !== planRef.planId || metadata.planVersion !== planRef.planVersion)
    return undefined;
  const receipts = events.flatMap((event) => readReceipt(attempt, event) ?? []);
  const ordered = workloads.flatMap((workload) => {
    if (!sameScope(metadata, workload.scope)) return [];
    return receipts.filter((receipt) => matchesStep(receipt, workload));
  });
  return DvtPostgresPublicationsSchema.safeParse(ordered).data;
}
