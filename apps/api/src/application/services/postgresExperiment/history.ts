/** Recheck scoped experiment receipts and their immutable artifacts once per distinct pair on read. */
import {
  CanvasPostgresExperimentHistorySchema,
  CanvasPostgresExperimentSchema,
  type CanvasPostgresExperiment,
  type CanvasPostgresExperimentHistory,
  type MeasureCanvasPostgresVariantsRequest,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import {
  ExperimentUnavailable,
  type IPreviewArtifacts,
  type StoredExperiment,
  type PreviewMeasurementInput,
} from '../../ports/canvasPostgresExperiment.js';
import { CanvasPlanUnavailable } from '../../ports/canvasPostgresPlanStore.js';
import type { CanvasPostgresTarget } from '../resolveCanvasPostgresTarget.js';

import { forecastContrasts, previewVolumes, timedPreviews } from './statistics.js';

export function boundReceipt(
  target: CanvasPostgresTarget,
  record: StoredExperiment,
  request?: MeasureCanvasPostgresVariantsRequest
): CanvasPostgresExperiment {
  if (target.bindingSha256 !== record.bindingSha256)
    throw new CanvasPlanUnavailable('request_conflict');
  const e = CanvasPostgresExperimentSchema.parse(record.evidence);
  if (request && jcsCanonicalize(e.request) !== jcsCanonicalize(request))
    throw new CanvasPlanUnavailable('request_conflict');
  const { scope, closure } = target.resolved;
  const current = [scope, closure.connectionRef, target.subject];
  if (jcsCanonicalize(current) !== jcsCanonicalize([e.scope, e.connectionRef, e.request.subject]))
    throw new ExperimentUnavailable('storage_unavailable');
  return e;
}

export async function verifyVariants(
  artifacts: IPreviewArtifacts,
  record: CanvasPostgresExperiment,
  expected: PreviewMeasurementInput['variants']
): Promise<void> {
  try {
    const { tenantId } = record.scope;
    for (const key of ['A', 'B'] as const) {
      const verified = await artifacts.verify(tenantId, record.variants[key]);
      if (jcsCanonicalize(verified) !== jcsCanonicalize(expected[key]))
        throw new ExperimentUnavailable('artifact_unavailable');
    }
  } catch {
    throw new ExperimentUnavailable('artifact_unavailable');
  }
}

export async function verifiedHistory(
  records: readonly StoredExperiment[],
  target: CanvasPostgresTarget,
  artifacts: IPreviewArtifacts,
  pair: PreviewMeasurementInput['variants']
): Promise<CanvasPostgresExperimentHistory> {
  const verified = new Set<string>();
  const experiments = records.map((record) => boundReceipt(target, record));
  for (const entry of experiments) {
    const key = jcsCanonicalize(entry.variants);
    if (verified.has(key)) continue;
    await verifyVariants(artifacts, entry, pair);
    verified.add(key);
  }
  return CanvasPostgresExperimentHistorySchema.parse({
    experiments,
    volumes: previewVolumes(timedPreviews(experiments)),
    contrasts: forecastContrasts(experiments),
    ...(experiments.length ? { statements: { A: pair.A.statement, B: pair.B.statement } } : {}),
  });
}
