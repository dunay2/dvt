/**
 * Match the terminal event and native attempt identically on both sides of the Run API.
 * @baseline ADR-0003: The engine owns execution evidence.
 * @baseline ADR-0060: Native dbt files own model definitions.
 * @decision Match terminal events to the native attempt, plan identity and result before exposing evidence.
 * @version 1.0.0
 */
import { StepDiagnosticSchema, type StepDiagnostic } from '../../schema-packs/run-events.js';
import type { EventEnvelope } from '../engine/RunStateVocabulary.v1.js';

import {
  DBT_DIAGNOSTIC_KIND,
  DBT_DIAGNOSTIC_MAX_BYTES,
  type DbtStepEvidence,
} from './DbtStepEvidence.v1.js';

export function dbtEventDiagnostic(event: EventEnvelope): StepDiagnostic | null {
  if (event.eventType !== 'StepCompleted' && event.eventType !== 'StepFailed') return null;
  const link = StepDiagnosticSchema.safeParse(event.payload?.['diagnostic']).data;
  if (link?.status !== 'available') return link ?? null;
  const { artifactKind, sizeBytes } = link.artifactRef;
  return artifactKind === DBT_DIAGNOSTIC_KIND && sizeBytes <= DBT_DIAGNOSTIC_MAX_BYTES
    ? link
    : null;
}

const identityFields = [
  'tenantId',
  'projectId',
  'environmentId',
  'runId',
  'stepId',
  'logicalAttemptId',
  'planId',
  'planVersion',
] as const;

export function matchesDbtStepEvidence(event: EventEnvelope, evidence: DbtStepEvidence): boolean {
  const link = dbtEventDiagnostic(event);
  const outcome = event.eventType === 'StepCompleted' ? 'COMPLETED' : 'FAILED';
  return (
    link?.status === 'available' &&
    evidence.outcome === outcome &&
    evidence.activityAttempt === link.activityAttempt &&
    identityFields.every((field) => event[field] === evidence[field])
  );
}
