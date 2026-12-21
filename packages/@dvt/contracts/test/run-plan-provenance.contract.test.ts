import { describe, expect, it } from 'vitest';

import { RunProvenanceChainSchema } from '../src/index.js';

const persistedPlan = {
  planRecordId: '1'.repeat(64),
  planVersion: '1.0',
  sourceRef: 'plan://retained',
  canonicalPlanSha256: '2'.repeat(64),
};
const dbtProjectContentSetSha256 = 'a'.repeat(64);
const graphArtifact = { repo: 'demo/sales', path: 'graphs/orders.yaml' };

describe('public Run plan provenance', () => {
  it.each([
    { persistedPlan },
    { persistedPlan, authoring: { graphArtifact } },
    { persistedPlan, authoring: { dbtProjectContentSetSha256 } },
  ])('retains the available public evidence', (value) => {
    expect(RunProvenanceChainSchema.parse(value)).toEqual(value);
  });

  it.each([
    { dbtProjectContentSetSha256: 'a'.repeat(63) },
    { dbtProjectContentSetSha256: 'z'.repeat(64) },
    { dbtProjectContentSetSha256, graphArtifact },
    { dbtProjectContentSetSha256, dbtVariablesJson: '{}' },
    { dbtProjectContentSetSha256, executionTarget: { credentialRef: 'vault:secret' } },
    { dbtProjectContentSetSha256, projectRoot: 'private/project' },
    {},
  ])('rejects invalid, mixed or private authoring data', (authoring) => {
    expect(RunProvenanceChainSchema.safeParse({ persistedPlan, authoring }).success).toBe(false);
  });
});
