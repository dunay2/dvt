/** Keep historical project and plan fingerprints separate in the Runs adapter. */
import type { RunProvenanceChain } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';
import { mapUnknownRecordToSnapshot } from './runsApiSnapshotMapper';

const persistedPlan = {
  planRecordId: 'plan-1',
  planVersion: '1.0',
  sourceRef: 'plan://history',
  canonicalPlanSha256: 'b'.repeat(64),
};
const digest = 'a'.repeat(64);
function decode(authoring: unknown): RunProvenanceChain | undefined {
  return mapUnknownRecordToSnapshot({
    runId: 'run_1',
    status: 'FAILED',
    provenance: { persistedPlan, authoring },
  })?.provenance;
}

describe('snapshot file revision', () => {
  const snapshot = {
    runId: 'run_1',
    status: 'FAILED',
    provenance: { persistedPlan, authoring: { dbtProjectContentSetSha256: digest } },
  };
  const recordedAt = '2026-01-23T12:00:00.000Z';
  const zero = {
    executor: 'postgres',
    environmentId: 'dev',
    sinkTable: 'public.orders',
    rowsWritten: 0,
    startedAt: recordedAt,
    completedAt: recordedAt,
    durationMs: 0,
  };
  const summary = {
    executor: 'dbt',
    nodeCount: 2,
    stepCount: 1,
    sourceTables: ['orders'],
    sinkTables: ['costs'],
  };
  const failure = { stepId: 'step_1', failedAt: recordedAt };
  it('preserves zero measurements and projects only public fields', () => {
    const materialization = { ...zero, private: 'never' };
    const result = mapUnknownRecordToSnapshot({
      ...snapshot,
      materialization,
      execution: { failure, materialization },
      planSummary: summary,
    });
    expect(result?.materialization).toEqual(zero);
    expect(result?.execution).toEqual({ failure, materialization: zero });
    expect(result?.planSummary).toEqual(summary);
  });
  it.each([
    { rowsWritten: -1 },
    { rowsWritten: 1.5 },
    { durationMs: -1 },
    { completedAt: 'not a date' },
  ])('drops an invalid measurement without losing a failure or revision', (patch) => {
    const materialization = { ...zero, ...patch };
    const result = mapUnknownRecordToSnapshot({
      ...snapshot,
      materialization,
      execution: { materialization, failure },
    });
    expect(result?.execution).toEqual({ failure });
    expect(result?.materialization).toBeUndefined();
    expect(result?.provenance).toEqual(snapshot.provenance);
  });
  it.each([{ stepCount: -1 }, { nodeCount: 1.5 }, { sourceTables: [] }, { sinkTables: [' '] }])(
    'discards unusable relation summaries',
    (patch) => {
      expect(
        mapUnknownRecordToSnapshot({ ...snapshot, planSummary: { ...summary, ...patch } })
          ?.planSummary
      ).toBeUndefined();
    }
  );
  const pointer = { kind: 'log', label: 'Log', value: 'runId=run_1' };
  const diagnostics = { runId: 'run_1', status: 'FAILED', pointers: [pointer], durationMs: 0 };
  it('ignores malformed optional fields but rejects a corrupt pointer set', () => {
    const result = mapUnknownRecordToSnapshot({
      ...snapshot,
      diagnostics: { ...diagnostics, adapter: 123 },
      execution: { failure: { ...failure, reason: 42 } },
    });
    expect(result?.execution).toEqual({ failure });
    expect(result?.diagnostics).toEqual({ ...diagnostics, status: 'failed' });
    expect(
      mapUnknownRecordToSnapshot({
        ...snapshot,
        diagnostics: { ...diagnostics, pointers: [pointer, { kind: 'secret' }] },
      })?.diagnostics
    ).toBeUndefined();
  });
  it('requires both control decisions to be recognized', () => {
    const cancel = { available: true };
    const controls = { cancel, recover: { available: false, reason: 'run_active' } };
    expect(mapUnknownRecordToSnapshot({ ...snapshot, controls })?.controls).toEqual(controls);
    expect(
      mapUnknownRecordToSnapshot({ ...snapshot, controls: { cancel } })?.controls
    ).toBeUndefined();
    expect(
      mapUnknownRecordToSnapshot({
        ...snapshot,
        controls: { cancel, recover: { available: false, reason: 'future' } },
      })?.controls
    ).toBeUndefined();
  });
  it('reads the retained file digest independently of the plan digest', () => {
    const authoring = { dbtProjectContentSetSha256: digest };
    expect(decode(authoring)).toEqual({ persistedPlan, authoring });
  });
  it.each([
    undefined,
    {},
    { dbtProjectContentSetSha256: 'short' },
    { dbtProjectContentSetSha256: digest, dbtVariablesJson: '{}' },
    { dbtProjectContentSetSha256: digest, graphArtifact: { repo: 'other', path: 'a.sql' } },
  ])('never infers a revision from missing or malformed authoring data', (authoring) => {
    expect(decode(authoring)).toEqual({ persistedPlan });
  });
});
