/** Decoded authority, not a second relational representation. */
import type { RelRoot } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanSchema, type Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { toBinary } from '@bufbuild/protobuf';
import type { DvtSubstraitAuthoringSidecarV1 } from '@dvt/contracts';
import { sha256Hex } from '@dvt/crypto';

export type SubstraitDocument = Readonly<{
  plan: Plan;
  sidecar: DvtSubstraitAuthoringSidecarV1;
}>;

export class SubstraitAnalysisError extends Error {
  constructor(
    readonly code:
      | 'invalid_structure'
      | 'invalid_binding'
      | 'unsupported_relation'
      | 'unknown_relation'
      | 'stale_document',
    message: string,
    readonly relationId?: string
  ) {
    super(message);
    this.name = 'SubstraitAnalysisError';
  }
}

export function requirePlanRoot(plan: Plan): RelRoot {
  const root = plan.relations[0]?.relType;
  if (root?.case !== 'root' || root.value.input == null)
    throw new SubstraitAnalysisError(
      'invalid_structure',
      'Expected one rooted Substrait relation.'
    );
  return root.value;
}

export function validateRevision(document: SubstraitDocument): void {
  const expectedHash = document.sidecar.semanticPlanSha256;
  if (
    expectedHash !== '0'.repeat(64) &&
    expectedHash !== sha256Hex(toBinary(PlanSchema, document.plan))
  ) {
    throw new SubstraitAnalysisError('stale_document', 'The plan and sidecar revisions differ.');
  }
}
