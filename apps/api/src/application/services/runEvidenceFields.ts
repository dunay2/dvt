/** Owned concern: select the recorded attempt and read fields only from its events. */
import type { EventEnvelope } from '@dvt/contracts';

export function readCurrentAttempt(events: ReadonlyArray<EventEnvelope>) {
  const latest = deriveLatestLogicalAttemptId(events);
  return {
    attemptId: latest?.toString(),
    currentAttemptEvents:
      latest === undefined ? events : events.filter((event) => event.logicalAttemptId === latest),
  };
}

function deriveLatestLogicalAttemptId(events: ReadonlyArray<EventEnvelope>): number | undefined {
  let latestLogicalAttemptId: number | undefined;

  for (const event of events) {
    const logicalAttemptId = event.logicalAttemptId;
    if (!Number.isInteger(logicalAttemptId) || logicalAttemptId <= 0) {
      continue;
    }

    if (latestLogicalAttemptId === undefined || logicalAttemptId > latestLogicalAttemptId) {
      latestLogicalAttemptId = logicalAttemptId;
    }
  }

  return latestLogicalAttemptId;
}

export function deriveLatestEventString(
  events: ReadonlyArray<EventEnvelope>,
  field: keyof EventEnvelope
): string | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const value = readNonBlankString(events[index]?.[field]);
    if (value !== undefined) {
      return value;
    }
  }

  return undefined;
}

export function readNonBlankString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}
