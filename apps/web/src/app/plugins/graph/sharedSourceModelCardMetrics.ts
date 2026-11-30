import type { CanonicalNode } from '../../types/canonical';
import { buildAuthorityMetrics } from './graphNodeAuthorityMetrics';
import type { GraphNodeCardMetric } from './graphNodeCardStrategyContracts';
import { numericValue, resolveColumnCount } from './graphNodeCardStrategyUtils';
import { buildGraphNodeOperationalSummary } from './graphNodeOperationalSummary';
import type { GraphNodeCardCopy } from './graphNodeOperationalValues';
import { buildGraphNodeVolumeMetricProjection } from './graphNodeSourceMetricProjection';

type CardMetricsInput = Readonly<{
  node: CanonicalNode;
  metadata: Record<string, unknown>;
  data: Record<string, unknown>;
  isSource: boolean;
  title: string;
  locale?: string;
  copy: GraphNodeCardCopy;
}>;

function volumeMetric(
  fallback: GraphNodeCardMetric,
  projected: GraphNodeCardMetric | undefined,
  current: readonly GraphNodeCardMetric[]
): GraphNodeCardMetric {
  if (projected) return { ...projected, id: fallback.id, icon: fallback.icon };
  return current.find((metric) => metric.id === fallback.id) ?? fallback;
}

function cardMetrics(
  current: readonly GraphNodeCardMetric[],
  projected: readonly GraphNodeCardMetric[],
  isSource: boolean,
  copy: GraphNodeCardCopy
) {
  const replaced = new Set(['rows', 'size']);
  if (!isSource) replaced.add('last-run');
  const rows = projected.find((metric) => metric.id === 'rows');
  const size = projected.find((metric) => metric.id === 'bytes' || metric.id === 'estimated-bytes');
  return [
    ...current.filter((metric) => !replaced.has(metric.id)),
    volumeMetric(
      { id: 'rows', icon: 'rows', label: copy.rowsLabel, value: copy.notCalculatedLabel },
      rows,
      current
    ),
    volumeMetric(
      { id: 'size', icon: 'database', label: copy.sizeLabel, value: copy.notCalculatedLabel },
      size,
      current
    ),
  ];
}

export function buildSharedSourceModelCardMetrics(input: CardMetricsInput) {
  const { node, metadata, data, isSource, title, locale, copy } = input;
  const volume = buildGraphNodeVolumeMetricProjection({
    isSourceObject: isSource,
    metadata,
    data,
    locale,
  });
  const runtimeData = {
    ...data,
    durationMs:
      numericValue(data.durationMs) ??
      numericValue(metadata.durationMs) ??
      (node.lastDuration == null ? undefined : node.lastDuration * 1000),
  };
  const summary = buildGraphNodeOperationalSummary({
    projectionKind: isSource ? 'source' : 'execution',
    title,
    metadata,
    data,
    runtimeData,
    volumeMetricProjection: volume,
    columnCount: resolveColumnCount(metadata, data),
    locale,
  });
  return {
    metrics: buildAuthorityMetrics(node, metadata, runtimeData, isSource, copy).filter(
      (metric) => metric.id !== 'last-run'
    ),
    operationalMetrics: cardMetrics(summary.metrics, volume.metrics, isSource, copy),
    operationalDetail: summary.detail,
  };
}
