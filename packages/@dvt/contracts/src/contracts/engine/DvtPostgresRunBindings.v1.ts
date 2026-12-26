/**
 * Owned concern: bind each admitted PostgreSQL step to one immutable publication.
 * @baseline ADR-0066: publication is idempotent per destination and attempt.
 * @decision Cover every binding in the attempt token, independent of array order.
 * @consequence A retry cannot use the predecessor or publication of a sibling.
 * @version 1.0.0
 */
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import type { DvtOperationalRunWorkloadV1 } from '../planner/DvtOperationalWorkload.v1.js';
import { resolveDvtPostgresPublication } from '../planner/postgres/DvtPostgresPublicationBoundary.v1.js';

import type { DvtPostgresRunBindingV1 } from './RunExecutionContext.v1.js';

export const DVT_POSTGRES_MAX_PUBLICATIONS = 3;

type Attempt = Readonly<{
  runId: string;
  planId: string;
  planVersion: string;
  planSha256: string;
}>;

export type DvtPostgresPublicationSeed = Readonly<{
  workload: DvtOperationalRunWorkloadV1;
  expectedPredecessorToken: string;
}>;

type Descriptor = Omit<DvtPostgresRunBindingV1, 'publicationToken'>;

export function dvtPostgresTargetKey(target: Pick<Descriptor, 'schema' | 'relation'>): string {
  return JSON.stringify([target.schema, target.relation]);
}

/** Match physical inputs to siblings in the same bound connection, independent of logical reads. */
export function dvtPostgresSourcePublications<
  T extends Pick<Descriptor, 'stepId' | 'schema' | 'relation'>,
>(
  stepId: string,
  sources: DvtOperationalRunWorkloadV1['targetProjection']['sourceSchemas'],
  publications: readonly T[]
): T[] {
  const keys = new Set(
    sources.map(({ schema, table }) => dvtPostgresTargetKey({ schema, relation: table }))
  );
  return publications.filter(
    (entry) => entry.stepId !== stepId && keys.has(dvtPostgresTargetKey(entry))
  );
}

/** Validate control identities separately so only physical reads reach the publisher. */
export function dvtPostgresPublicationDependencies<
  T extends Pick<Descriptor, 'stepId' | 'schema' | 'relation'>,
>(
  workload: DvtOperationalRunWorkloadV1,
  publications: readonly T[]
): { stepIds: string[]; sources: T[] } | undefined {
  const { nodeId } = resolveDvtPostgresPublication(workload);
  const required = workload.requiredPublications ?? [];
  const siblings = new Set(publications.map((p) => p.stepId));
  if (required.some((id) => id === nodeId || !siblings.has(id))) return undefined;
  const sources = dvtPostgresSourcePublications(
    nodeId,
    workload.targetProjection.sourceSchemas,
    publications
  );
  return {
    stepIds: [...new Set([...required, ...sources.map((source) => source.stepId)])],
    sources,
  };
}

function describePublication({
  workload,
  expectedPredecessorToken,
}: DvtPostgresPublicationSeed): Descriptor {
  const { nodeId, target } = resolveDvtPostgresPublication(workload);
  return {
    stepId: nodeId,
    schema: target.schema,
    relation: target.relation,
    workloadSha256: sha256HexUtf8(jcsCanonicalize(workload)),
    expectedPredecessorToken,
  };
}

function bind(
  { runId, planId, planVersion, planSha256 }: Attempt,
  entries: Descriptor[]
): DvtPostgresRunBindingV1[] {
  const publications = entries.sort((a, b) =>
    a.stepId < b.stepId ? -1 : Number(a.stepId > b.stepId)
  );
  const manifest = sha256HexUtf8(
    jcsCanonicalize({
      schemaVersion: 'dvt-postgres-run.v1',
      runId,
      planId,
      planVersion,
      planSha256,
      publications,
    })
  );
  return publications.map((entry) => ({
    ...entry,
    publicationToken: sha256HexUtf8(jcsCanonicalize({ manifest, stepId: entry.stepId })),
  }));
}

export function createDvtPostgresRunBindings(
  attempt: Attempt,
  seeds: readonly DvtPostgresPublicationSeed[]
): DvtPostgresRunBindingV1[] {
  return bind(attempt, seeds.map(describePublication));
}

export function resolveDvtPostgresRunBinding(
  attempt: Attempt,
  bindings: readonly DvtPostgresRunBindingV1[],
  stepId: string,
  workload: DvtOperationalRunWorkloadV1
): DvtPostgresRunBindingV1 | undefined {
  const byId = new Map(bindings.map((binding) => [binding.stepId, binding]));
  const selected = byId.get(stepId);
  if (!selected || byId.size !== bindings.length) return undefined;
  const { publicationToken: _token, ...actual } = selected;
  const expected = describePublication({
    workload,
    expectedPredecessorToken: selected.expectedPredecessorToken,
  });
  if (jcsCanonicalize(actual) !== jcsCanonicalize(expected)) return undefined;
  const recomputed = bind(
    attempt,
    bindings.map(({ publicationToken: _ignored, ...entry }) => entry)
  );
  return recomputed.every(
    (entry) => byId.get(entry.stepId)?.publicationToken === entry.publicationToken
  )
    ? selected
    : undefined;
}
