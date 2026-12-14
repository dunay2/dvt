/**
 * Project persisted publication evidence only onto its exact configured Sink.
 * @baseline GH-3115: relation-only materialization cannot establish node ownership.
 * @decision Match immutable publication node ID and the contract-validated physical target.
 * @consequence No legacy/name fallback, destination query or cross-card metric attribution.
 * @version 2.0.0
 */
import {
  DvtPostgresRelationTargetV1Schema,
  type DvtPostgresPublicationEvidence,
} from '@dvt/contracts';

import type { DbtNodeData } from '../../components/canvas/DbtNodeComponent';
import { publicationTargetRows } from '../../services/runs/publicationTargetRows';
import type { RunSnapshot } from '../../ports/runs';
import { isRecord } from '../../types/canonicalGuards';

export type CanvasSinkRunEvidence = Readonly<{
  runId: string;
  nodeName: string;
  rowsInTarget: number;
  completedAt: string;
  durationMs: number;
  status: 'completed';
}>;

function matchesSinkTarget(
  data: DbtNodeData,
  target: DvtPostgresPublicationEvidence['target']
): boolean {
  const config = data.metadata?.config;
  if (!isRecord(config)) return false;
  const parsed = DvtPostgresRelationTargetV1Schema.safeParse({
    connectionRef: config.connectionRef,
    schema: config.schema,
    relation: config.table,
  });
  if (!parsed.success) return false;
  const { connectionRef, schema, relation } = parsed.data;
  if (connectionRef.connectionId !== target.connectionRef.connectionId) return false;
  return schema === target.schema && relation === target.relation;
}

export function resolveCanvasSinkRunEvidence(
  nodeId: string,
  data: DbtNodeData,
  snapshot: RunSnapshot | null | undefined
): CanvasSinkRunEvidence | null {
  if (data.role !== 'output' || data.pluginKind !== 'dvt:sink') return null;
  if (snapshot?.status !== 'completed') return null;
  const evidence = snapshot.publication;
  if (evidence?.publication.nodeId !== nodeId) return null;
  if (!matchesSinkTarget(data, evidence.target)) return null;

  return {
    runId: snapshot.runId,
    nodeName: data.name,
    rowsInTarget: publicationTargetRows(evidence),
    completedAt: evidence.completedAt,
    durationMs: evidence.durationMs,
    status: 'completed',
  };
}
