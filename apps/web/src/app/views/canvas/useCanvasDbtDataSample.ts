import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  asSha256HexString,
  ModelSqlDigestSchema,
  readWorkspaceDbtModelReference,
  TRANSFORM_DATA_SAMPLE_DEFAULT_LIMIT,
  type DbtSelectedModelExecutionSqlSelection,
} from '@dvt/contracts';
import { CanvasTransformDataSampleQueryError } from '../../ports/canvasDataSample';
import type { IDbtSelectedModelAnalysisQueryPort } from '../../ports/dbtSelectedModelAnalysis';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useOptionalDbtSelectedModelAnalysisQueryPort } from '../../services/AppServicesContext';
import type { CanonicalNode } from '../../types/canonical';
import type { useCanvasDataSample } from './useCanvasDataSample';

type DbtTarget = Readonly<{
  canvasId: string;
  uniqueId: string;
  revision?: DbtSelectedModelExecutionSqlSelection['expectedProjectRevision'];
}>;
type TargetEntry = Readonly<{ target: DbtTarget; name: string; key: string }>;
type TargetEntries = ReadonlyMap<string, TargetEntry>;
type SampleActions = Pick<
  ReturnType<typeof useCanvasDataSample>,
  'openDataSample' | 'invalidateDataSample'
>;

function dbtTarget(node: CanonicalNode): DbtTarget | undefined {
  const reference = readWorkspaceDbtModelReference(node);
  if (reference != null) return { canvasId: reference.canvasId, uniqueId: reference.uniqueId };
  const { dbtPreviewCanvasId, dbtPreviewRevision, dbtUniqueId, authority, resourceType } =
    node.metadata ?? {};
  if (authority !== 'dbt-project-files') return undefined;
  if (resourceType !== 'model') return undefined;
  if (dbtUniqueId !== node.id) return undefined;
  if (typeof dbtPreviewCanvasId !== 'string') return undefined;
  const revision = ModelSqlDigestSchema.safeParse(dbtPreviewRevision);
  if (!revision.success) return undefined;
  return {
    canvasId: dbtPreviewCanvasId,
    uniqueId: node.id,
    revision: asSha256HexString(revision.data),
  };
}

function buildTargets(
  canvasId: string | null,
  scope: WorkspaceScope | undefined,
  nodes: readonly CanonicalNode[]
): TargetEntries {
  const targets = new Map<string, TargetEntry>();
  if (canvasId == null || scope == null) return targets;
  for (const node of nodes) {
    const target = dbtTarget(node);
    if (target == null) continue;
    targets.set(node.id, {
      target,
      name: node.name,
      key: JSON.stringify([scope, canvasId, target]),
    });
  }
  return targets;
}

function invalidateChangedSamples(
  sampled: Map<string, string>,
  targets: TargetEntries,
  invalidate: SampleActions['invalidateDataSample']
): void {
  for (const [id, key] of sampled) {
    if (targets.get(id)?.key === key) continue;
    sampled.delete(id);
    invalidate(id);
  }
}

async function loadCurrentRows(
  query: IDbtSelectedModelAnalysisQueryPort,
  target: DbtTarget,
  isCurrent: () => boolean
) {
  const result = await query.analyzeSelectedModel({ canvasId: target.canvasId }, target.uniqueId, {
    expectedProjectRevision: target.revision,
    previewLimit: TRANSFORM_DATA_SAMPLE_DEFAULT_LIMIT,
  });
  if (!isCurrent() || result.preview == null) throw new CanvasTransformDataSampleQueryError();
  return result.preview;
}

export function useCanvasDbtDataSample({
  canvasId,
  scope,
  nodes,
  openDataSample,
  invalidateDataSample,
}: Readonly<{
  canvasId: string | null;
  scope: WorkspaceScope | undefined;
  nodes: readonly CanonicalNode[];
}> &
  SampleActions) {
  const query = useOptionalDbtSelectedModelAnalysisQueryPort();
  const targets = useMemo(() => buildTargets(canvasId, scope, nodes), [canvasId, nodes, scope]);
  const current = useRef<TargetEntries | null>(null);
  const sampled = useRef(new Map<string, string>());
  useEffect(() => {
    current.current = targets;
    invalidateChangedSamples(sampled.current, targets, invalidateDataSample);
    return () => {
      current.current = null;
    };
  }, [targets, invalidateDataSample]);

  return useCallback(
    (nodeId: string) => {
      const entry = targets.get(nodeId);
      if (entry == null || query == null) return undefined;
      const { target, name, key } = entry;
      return () => {
        const isCurrent = () => current.current?.get(nodeId)?.key === key;
        if (!isCurrent()) return;
        sampled.current.set(nodeId, key);
        openDataSample(nodeId, name, () => loadCurrentRows(query, target, isCurrent));
      };
    },
    [targets, query, openDataSample]
  );
}
