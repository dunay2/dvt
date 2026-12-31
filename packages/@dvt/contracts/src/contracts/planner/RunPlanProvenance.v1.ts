/**
 * Owned concern: allowlist caller-visible plan identity and authoring evidence for one Run.
 * The file fingerprint belongs to the project. It is independent of the plan and Git digests.
 * @baseline ADR-0043: The plan record owns persisted plan identity.
 * @baseline ADR-0060: A dbt project revision identifies file authoring.
 * @decision Keep plan identity independent of optional Git artifacts or a dbt project revision.
 * @version 1.0.0
 */
import { z } from 'zod';

import { isSha256HexString } from '../../utils/contractPrimitives.js';

import { GitArtifactRefSchema } from './PlanPreviewProvenance.v1.js';

const digest = z.string().refine(isSha256HexString);
const requiredText = z.string().trim().min(1);

const recordedPlan = z.object({
  persistedPlan: z.strictObject({
    planRecordId: requiredText,
    planVersion: requiredText,
    sourceRef: requiredText,
    canonicalPlanSha256: digest,
  }),
});

// Earlier Git-backed plans did not retain every field on both artifacts.
export const RunGitArtifactRefSchema = GitArtifactRefSchema.partial({
  ref: true,
  commitSha: true,
  contentSha256: true,
});

const authoring = z
  .strictObject({
    graphArtifact: RunGitArtifactRefSchema.optional(),
    sqlArtifact: RunGitArtifactRefSchema.optional(),
    dbtProjectContentSetSha256: digest.optional(),
  })
  .refine(
    (value) =>
      Boolean(value.graphArtifact || value.sqlArtifact) !==
      Boolean(value.dbtProjectContentSetSha256),
    {
      message: 'A Run has either Git artifacts or a dbt project file revision.',
    }
  );

export const RunProvenanceChainSchema = recordedPlan
  .extend({ authoring: authoring.optional() })
  .strict();

export type RunProvenanceChain = z.infer<typeof RunProvenanceChainSchema>;
export type RunGitArtifactRef = z.infer<typeof RunGitArtifactRefSchema>;
export type RunAuthoringProvenance = z.infer<typeof authoring>;

/** Keep valid plan identity when optional authoring evidence is unavailable or unrecognized. */
export function readRunProvenance(value: unknown): RunProvenanceChain | undefined {
  const result = RunProvenanceChainSchema.safeParse(value);
  return result.success ? result.data : recordedPlan.safeParse(value).data;
}
