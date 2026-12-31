/** Validate terminal identity before resolving the artifact and again after reading verified bytes. */
import {
  dbtEventDiagnostic,
  matchesDbtStepEvidence,
  DbtStepEvidenceSchema,
  StoredDbtStepEvidenceSchema,
  type StoredDbtStepEvidence,
  type DbtStepEvidence,
  type EventEnvelope,
  type StepDiagnostic,
} from '@dvt/contracts';

import type {
  DbtEvidenceAccess,
  DbtEvidenceQuery,
  IDbtStepEvidenceReader,
  IReadDbtStepEvidence,
} from '../ports/dbtStepEvidence.js';
import type { IGetRunEventsUseCase } from '../ports/runtime.js';

type Available = Extract<StepDiagnostic, { status: 'available' }>;

function matchesScope(event: EventEnvelope, { scope }: DbtEvidenceAccess): boolean {
  if (scope.resource !== 'environment') return false;
  return (
    scope.tenantId.value === event.tenantId &&
    scope.projectId.value === event.projectId &&
    scope.environmentId.value === event.environmentId
  );
}

function eventReference(
  event: EventEnvelope,
  query: DbtEvidenceQuery,
  context: DbtEvidenceAccess
): Available | null {
  if (!matchesScope(event, context) || !event.stepId) return null;
  if (event.runId !== query.runId || event.runSeq !== query.runSeq) return null;
  const link = dbtEventDiagnostic(event);
  return link?.status === 'available' ? link : null;
}

export class ReadDbtStepEvidence implements IReadDbtStepEvidence {
  constructor(
    private readonly events: IGetRunEventsUseCase,
    private readonly artifacts: IDbtStepEvidenceReader | undefined
  ) {}

  async execute(
    query: DbtEvidenceQuery,
    context: DbtEvidenceAccess
  ): Promise<DbtStepEvidence | null> {
    const stored = await this.readStored(query, context);
    return stored ? DbtStepEvidenceSchema.strip().parse(stored) : null;
  }

  async readStored(
    query: DbtEvidenceQuery,
    context: DbtEvidenceAccess
  ): Promise<StoredDbtStepEvidence | null> {
    const { items } = await this.events.execute(
      { runId: query.runId, afterSeq: query.runSeq - 1, limit: 1 },
      context
    );
    const event = items[0];
    if (!event || !this.artifacts) return null;
    const link = eventReference(event, query, context);
    if (!link) return null;
    const { sha256, sizeBytes } = link.artifactRef;
    try {
      const stored = await this.artifacts.read(event.tenantId, { sha256, sizeBytes });
      const evidence = StoredDbtStepEvidenceSchema.parse(stored);
      return matchesDbtStepEvidence(event, evidence) ? evidence : null;
    } catch {
      return null;
    }
  }
}
