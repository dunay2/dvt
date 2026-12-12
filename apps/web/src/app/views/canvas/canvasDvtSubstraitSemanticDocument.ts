/** Pair the pinned Plan bytes with the editor's identity sidecar. */
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  DVT_SUBSTRAIT_AUTHORING_SIDECAR_SCHEMA_VERSION,
  DVT_SUBSTRAIT_PROFILE_REF_V1,
  DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
  canonicalizeDvtSubstraitSemanticDocumentV1,
  type DvtSubstraitAuthoringSidecarV1,
  type DvtSubstraitSemanticDocumentV1,
} from '@dvt/contracts';
import { decodeDvtSubstraitPlanV1, encodeDvtSubstraitPlanV1 } from '@dvt/contracts/substrait';

export type DvtSubstraitSemanticDraft = Readonly<{
  plan: Plan;
  sidecar: DvtSubstraitAuthoringSidecarV1;
}>;

export function decodeDvtSubstraitSemanticDocument(input: unknown): DvtSubstraitSemanticDraft {
  const document = canonicalizeDvtSubstraitSemanticDocumentV1(input);
  return {
    plan: decodeDvtSubstraitPlanV1(document),
    sidecar: document.sidecar,
  };
}

export function encodeDvtSubstraitSemanticDocument(
  draft: DvtSubstraitSemanticDraft
): DvtSubstraitSemanticDocumentV1 {
  const semanticPlan = encodeDvtSubstraitPlanV1(draft.plan);
  return canonicalizeDvtSubstraitSemanticDocumentV1({
    schemaVersion: DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
    profile: DVT_SUBSTRAIT_PROFILE_REF_V1,
    semanticPlan,
    sidecar: {
      ...draft.sidecar,
      schemaVersion: DVT_SUBSTRAIT_AUTHORING_SIDECAR_SCHEMA_VERSION,
      semanticPlanSha256: semanticPlan.sha256,
    },
  });
}
