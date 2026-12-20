/** Correlate safe native observations to the execution activity, independent of event delivery. */
import type { StepResult } from '@dvt/adapter-temporal';
import {
  DBT_DIAGNOSTIC_KIND,
  DbtStepEvidenceSchema,
  StepDiagnosticSchema,
  type DbtStepEvidence,
  type StepArtifactRef,
} from '@dvt/contracts';

import { resolveDbtCliSubcommand } from '../dbtPluginManifest.js';
import type { DbtPluginExecutionInput } from '../dbtPluginTypes.js';

import { DbtDiagnosticCapture } from './DbtDiagnosticCapture.js';

export interface DbtDiagnosticPublisher {
  activityAttempt(): number;
  publish(evidence: DbtStepEvidence): Promise<StepArtifactRef>;
}

export async function executeWithDbtEvidence(
  input: DbtPluginExecutionInput,
  publisher: DbtDiagnosticPublisher | undefined,
  execute: (capture?: DbtDiagnosticCapture) => Promise<StepResult>
): Promise<StepResult> {
  if (!publisher) return execute();
  const startedAt = new Date().toISOString();
  const capture = new DbtDiagnosticCapture();
  const result = await execute(capture);
  try {
    const { tenantId, projectId, environmentId, runId, logicalAttemptId } = input.runContext;
    const { planId, planVersion, planSha256 } = input.runExecutionContext;
    const activityAttempt = publisher.activityAttempt();
    const artifactRef = await publisher.publish(
      DbtStepEvidenceSchema.parse({
        schemaVersion: DBT_DIAGNOSTIC_KIND,
        tenantId,
        projectId,
        environmentId,
        runId,
        logicalAttemptId,
        planId,
        planVersion,
        planSha256,
        stepId: input.step.stepId,
        activityAttempt,
        command: resolveDbtCliSubcommand(input.step.kind),
        startedAt,
        finishedAt: new Date().toISOString(),
        outcome: result.status,
        observations: capture.finish(),
      })
    );
    const diagnostic = StepDiagnosticSchema.parse({
      status: 'available',
      artifactRef,
      activityAttempt,
    });
    return { ...result, diagnostic };
  } catch {
    return { ...result, diagnostic: { status: 'unavailable' } };
  }
}
