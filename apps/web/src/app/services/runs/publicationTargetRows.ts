/** Older receipts only stored the destination size in rowsWritten. */
import type { DvtPostgresPublicationEvidence } from '@dvt/contracts';

export function publicationTargetRows(evidence: DvtPostgresPublicationEvidence): number {
  return evidence.rowsInTarget ?? evidence.rowsWritten;
}
