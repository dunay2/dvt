import {
  readDvtPostgresPublicationEvidence,
  type CanonicalRunStatus,
  type DvtPostgresPublicationEvidence,
  type EventEnvelope,
} from '@dvt/contracts';

export function deriveDvtPostgresPublicationEvidence(
  status: CanonicalRunStatus['status'],
  events: ReadonlyArray<EventEnvelope>
): DvtPostgresPublicationEvidence | undefined {
  if (status !== 'COMPLETED') {
    return undefined;
  }

  for (let index = events.length - 1; index >= 0; index -= 1) {
    const receipt = readDvtPostgresPublicationEvidence(events[index]?.payload?.['resultEvidence']);
    if (receipt) {
      return receipt;
    }
  }

  return undefined;
}
