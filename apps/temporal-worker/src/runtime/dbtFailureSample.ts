/** Sample persistence is optional and cannot change the confirmed step outcome. */
import {
  DbtSampleIdentitySchema,
  StoredDbtTestFailureSampleSchema,
  dbtSampleBindingHash,
  type DbtStepEvidence,
  type StoredDbtStepEvidence,
  type StoredDbtTestFailureSample,
} from '@dvt/contracts';
import type { DbtFailureSampleSource } from '@dvt/temporal-dbt-plugin';

import { readDbtFailureTable } from './dbtFailureTable.js';

type WriteSample = (
  sample: StoredDbtTestFailureSample
) => Promise<{ sha256: string; sizeBytes: number }>;

function matchesFailedTest(evidence: DbtStepEvidence, source: DbtFailureSampleSource): boolean {
  return (
    evidence.outcome === 'FAILED' &&
    evidence.command === 'test' &&
    evidence.observations.result?.status === 'fail' &&
    source.request.invocationId === evidence.observations.invocationId
  );
}

export async function attachDbtFailureSample(
  evidence: DbtStepEvidence,
  source: DbtFailureSampleSource | undefined,
  bindings: string | undefined,
  write: WriteSample
): Promise<StoredDbtStepEvidence> {
  if (!source || !matchesFailedTest(evidence, source)) return evidence;
  try {
    const { connectionId, credentialRef, request } = source;
    const sample = await readDbtFailureTable(bindings, source);
    const stored = StoredDbtTestFailureSampleSchema.parse({
      schemaVersion: 'dbt-test-failure-sample.v1',
      identity: DbtSampleIdentitySchema.strip().parse(evidence),
      connectionId,
      bindingSha256: dbtSampleBindingHash({
        connectionId,
        credentialRef,
        database: request.database,
      }),
      sample,
    });
    const failureSampleRef = await write(stored);
    return { ...evidence, failureSampleAvailable: true, failureSampleRef };
  } catch {
    return { ...evidence, failureSampleAvailable: false };
  }
}
