/** Decode imported plan envelopes and legacy artifact metadata at the HTTP boundary. */
import {
  parseExecutionPlan,
  parsePlanPreviewProvenance,
  parsePlanRef,
  type ExecutionPlan,
} from '@dvt/contracts';

import type { PlanRef } from '../../types/engine';
import type { PlanViewModel } from '../../types/plans';

type PlanPreviewView = NonNullable<PlanViewModel['preview']>;

export function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

export function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function parseArtifactRef(value: unknown):
  | {
      repo: string;
      path: string;
      ref?: string;
      commitSha?: string;
      contentSha256?: string;
    }
  | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const candidate = value as Record<string, unknown>;
  const repo = asString(candidate.repo);
  const path = asString(candidate.path);
  if (!repo || !path) {
    return undefined;
  }

  return {
    repo,
    path,
    ...(asString(candidate.ref) ? { ref: asString(candidate.ref) } : {}),
    ...(asString(candidate.commitSha) ? { commitSha: asString(candidate.commitSha) } : {}),
    ...(asString(candidate.contentSha256)
      ? { contentSha256: asString(candidate.contentSha256) }
      : {}),
  };
}

function parsePreviewProvenance(value: unknown): PlanPreviewView['provenance'] {
  const record = asRecord(value);
  if (record == null) {
    return undefined;
  }

  if (typeof record.kind === 'string') {
    return parsePlanPreviewProvenance(value);
  }

  const graphArtifact = parseArtifactRef(record.graphArtifact);
  const sqlArtifact = parseArtifactRef(record.sqlArtifact);
  return graphArtifact == null && sqlArtifact == null
    ? undefined
    : {
        ...(graphArtifact == null ? {} : { graphArtifact }),
        ...(sqlArtifact == null ? {} : { sqlArtifact }),
      };
}

function decodeSummary(value: unknown): PlanPreviewView['summary'] {
  const summary = asRecord(value);
  if (!summary) return;
  const { executor, nodeCount, stepCount } = summary;
  if (executor !== 'postgres' && executor !== 'dbt') return;
  if (typeof nodeCount !== 'number' || typeof stepCount !== 'number') return;
  return {
    executor,
    nodeCount,
    stepCount,
    sourceTables: asStringArray(summary.sourceTables),
    sinkTables: asStringArray(summary.sinkTables),
  };
}
function decodePersistence(value: unknown): PlanPreviewView['persisted'] {
  const record = asRecord(value);
  const planRecordId = asString(record?.planRecordId);
  const canonicalPlanSha256 = asString(record?.canonicalPlanSha256);
  if (!planRecordId || !canonicalPlanSha256) return;
  return { planRecordId, canonicalPlanSha256 };
}

export function parseContractPlanPayload(payload: unknown): {
  contractPlan: ExecutionPlan;
  planRef: PlanRef;
  preview: PlanPreviewView;
} {
  const envelope = asRecord(payload);
  if (!envelope) throw new Error('Invalid plans payload: expected object envelope');
  if (envelope.plan === undefined || envelope.planRef === undefined) {
    throw new Error('Invalid plans payload: expected { plan, planRef }');
  }
  const contractPlan = parseExecutionPlan(envelope.plan);
  const planRef = parsePlanRef(envelope.planRef);
  return { contractPlan, planRef, preview: decodeImportMetadata(envelope) };
}

function decodeImportMetadata(envelope: Record<string, unknown>): PlanPreviewView {
  const summary = decodeSummary(envelope.planSummary);
  const persisted = decodePersistence(envelope.persisted);
  const provenance = parsePreviewProvenance(envelope.provenance);
  return {
    ...(summary && { summary }),
    ...(persisted && { persisted }),
    ...(provenance && { provenance }),
  };
}
