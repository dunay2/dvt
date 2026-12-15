/** Owned concern: present retained run facts with consistent fallbacks for missing evidence. */
import type { MaterializationEvidence, RunSnapshot } from '../../ports/runs';
import type { RunStatesCopy } from './runStatesCopy';
import { formatRunDuration, isKnownRunField } from './runStatesModel';

type Labels = Readonly<{ copy: RunStatesCopy; language: string }>;

function lifecycle(snapshot: RunSnapshot, { copy, language }: Labels) {
  return [
    [
      copy.durationLabel,
      snapshot.durationMs == null ? copy.scopeUnavailable : formatRunDuration(snapshot.durationMs),
    ],
    [
      copy.startedLabel,
      snapshot.startedAt
        ? new Date(snapshot.startedAt).toLocaleString(language)
        : copy.scopeUnavailable,
    ],
    [
      copy.runFinishedLabel,
      snapshot.completedAt && new Date(snapshot.completedAt).toLocaleString(language),
    ],
  ];
}

export function runSummaryFacts(
  snapshot: RunSnapshot,
  evidence: MaterializationEvidence | undefined,
  labels: Labels
) {
  const { copy } = labels;
  const summary = snapshot.planSummary;
  const step = [snapshot.currentStepId, snapshot.execution?.activeStepId].find(isKnownRunField);
  return [
    ...lifecycle(snapshot, labels),
    [
      copy.runTableHeaders.environment,
      [snapshot.environment, evidence?.environmentId].find(isKnownRunField) ??
        copy.scopeUnavailable,
    ],
    [
      copy.executorLabel,
      [snapshot.executor, summary?.executor, evidence?.executor].find(isKnownRunField) ??
        copy.scopeUnavailable,
    ],
    [copy.stepsLabel, summary && copy.planCounts(summary.stepCount, summary.nodeCount)],
    [copy.currentStepLabel, step],
  ];
}
