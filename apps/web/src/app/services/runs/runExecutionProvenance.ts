/** Project the selected run's events into artifact evidence, without UI dependencies. */
import {
  DvtPostgresPublicationEvidenceSchema,
  StepArtifactRefSchema,
  type StepArtifactRef,
} from '@dvt/contracts';
import type { RunEvent } from '../../types/engine';

type ProvenanceArtifact = StepArtifactRef & Readonly<{ stepId: string; emittedAt: string }>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function matchesReceipt(start: RunEvent, end: RunEvent, artifact: ProvenanceArtifact): boolean {
  const receipt = DvtPostgresPublicationEvidenceSchema.safeParse(
    end.payload?.['resultEvidence']
  ).data;
  if (!receipt || start.runSeq >= end.runSeq) return false;
  const sql = receipt.projection.sqlArtifact;
  return (
    artifact.artifactKind === 'compiled-sql' &&
    sql.storageUri === artifact.storageUri &&
    sql.sha256 === artifact.sha256 &&
    sql.sizeBytes === artifact.sizeBytes
  );
}

function attemptKey(event: RunEvent): string {
  return JSON.stringify([event.runId, event.stepId, event.logicalAttemptId]);
}

function publicationReceipts(events: readonly RunEvent[]): Map<string, RunEvent> {
  const receipts = new Map<string, RunEvent>();
  for (const event of events) {
    if (event.eventType !== 'StepCompleted') continue;
    const evidence = event.payload?.['resultEvidence'];
    if (isRecord(evidence) && evidence.evidenceType === 'dvt-postgres-publication')
      receipts.set(attemptKey(event), event);
  }
  return receipts;
}

export function deriveExecutionProvenance(runId: string, timeline: readonly RunEvent[]) {
  const events = timeline.filter((event) => event.runId === runId);
  const receipts = publicationReceipts(events);
  let conflict = false;
  const seen = new Set<string>();
  const provenance: ProvenanceArtifact[] = [];

  for (const event of events) {
    const artifact = readStepArtifact(event);
    if (artifact == null) continue;

    const receipt = receipts.get(attemptKey(event));
    if (receipt && !matchesReceipt(event, receipt, artifact)) {
      conflict = true;
      continue;
    }
    receipts.delete(attemptKey(event));
    const dedupeKey = `${artifact.stepId}|${artifact.storageUri}|${artifact.sha256}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);

    provenance.push(artifact);
  }

  return { provenance, conflict, missing: receipts.size > 0 };
}

function readStepArtifact(event: RunEvent): ProvenanceArtifact | null {
  if (event.eventType !== 'StepStarted') return null;
  if (!event.stepId) return null;
  const parsed = StepArtifactRefSchema.safeParse(event.payload?.['stepArtifactRef']);
  if (!parsed.success) return null;
  return { stepId: event.stepId, emittedAt: event.emittedAt, ...parsed.data };
}
