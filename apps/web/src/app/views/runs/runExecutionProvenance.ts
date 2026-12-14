/** Match authorized step references to publication receipts within a run attempt. */
import { StepArtifactRefSchema } from '@dvt/contracts';
import { parseDvtPostgresPublicationEvidence } from '../../services/runs/dvtPostgresPublicationDecoder';
import type { RunWorkspaceViewModel } from '../../services/runs/runWorkspaceModel';

type ProvenanceArtifact = {
  stepId: string;
  emittedAt: string;
  artifactKind: string;
  storageUri: string;
  sha256: string;
  sizeBytes: number;
  encoding?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

type TimelineEvent = RunWorkspaceViewModel['timeline']['events'][number];

function matchesReceipt(
  start: TimelineEvent,
  end: TimelineEvent,
  artifact: ProvenanceArtifact
): boolean {
  const receipt = parseDvtPostgresPublicationEvidence(end.payload?.['resultEvidence']);
  if (!receipt || start.runSeq >= end.runSeq) return false;
  const sql = receipt.projection.sqlArtifact;
  return (
    artifact.artifactKind === 'compiled-sql' &&
    sql.storageUri === artifact.storageUri &&
    sql.sha256 === artifact.sha256 &&
    sql.sizeBytes === artifact.sizeBytes
  );
}

function attemptKey(event: TimelineEvent): string {
  return JSON.stringify([event.runId, event.stepId, event.logicalAttemptId]);
}

function publicationReceipts(workspace: RunWorkspaceViewModel): Map<string, TimelineEvent> {
  const receipts = new Map<string, TimelineEvent>();
  for (const event of workspace.timeline.events) {
    if (event.eventType !== 'StepCompleted') continue;
    const evidence = event.payload?.['resultEvidence'];
    if (isRecord(evidence) && evidence.evidenceType === 'dvt-postgres-publication')
      receipts.set(attemptKey(event), event);
  }
  return receipts;
}

export function deriveExecutionProvenance(workspace: RunWorkspaceViewModel) {
  const receipts = publicationReceipts(workspace);
  let conflict = false;
  const seen = new Set<string>();
  const provenance: ProvenanceArtifact[] = [];

  for (const event of workspace.timeline.events) {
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

function readStepArtifact(
  event: RunWorkspaceViewModel['timeline']['events'][number]
): ProvenanceArtifact | null {
  if (event.eventType !== 'StepStarted') return null;
  if (!event.stepId) return null;
  const parsed = StepArtifactRefSchema.safeParse(event.payload?.['stepArtifactRef']);
  if (!parsed.success) return null;
  return { stepId: event.stepId, emittedAt: event.emittedAt, ...parsed.data };
}
