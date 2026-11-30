/** Owned concern: sharedSourceModelGraphNodeCardStrategy. */

import type { CanonicalNode, PluginNodeKind } from '../../types/canonical';
import { hasDbtCompatibilityMetadata } from '../../views/canvas/canvasDbtAuthoringModel';
import { isCanvasNodePresentationCopy } from '../../components/canvas/canvasNodePresentationCopy.contract';
import {
  isCanvasNodePresentationTruth,
  needsCanvasInputReconnection,
} from '../../components/canvas/canvasNodePresentationTruth.contract';
import { resolveGraphNodeCardCopy } from './graphNodeCardCopyTokens';
import { buildSharedSourceModelCardMetrics } from './sharedSourceModelCardMetrics';
import { buildGraphNodeTitlePresentation } from './graphNodeTitlePresentation';
import type {
  GraphNodeCardReadModel,
  GraphNodeCardStrategy,
} from './graphNodeCardStrategyContracts';
import {
  buildGraphNodeSourceIdentity,
  metadataOf,
  resolveGraphNodeRelationPath,
  resolveNodeCardAccentTone,
  resolveNodeCardHealth,
  stringValue,
} from './graphNodeCardStrategyUtils';
import { buildTitleDetail } from './graphNodeAuthorityMetrics';

const SHARED_SOURCE_MODEL_KINDS = new Set<PluginNodeKind>(['dvt:source', 'dvt:transform']);

function inputNotice(truth: unknown, copy: ReturnType<typeof resolveGraphNodeCardCopy>) {
  if (!isCanvasNodePresentationTruth(truth)) return null;
  if (needsCanvasInputReconnection(truth.relationalComposition))
    return copy.relationalCompositionIncompleteLabel;
  return truth.recheckingModelInputs === true && truth.columns.state === 'pending'
    ? copy.checkingInputsLabel
    : null;
}

export function isSharedSourceModelKind(kind: PluginNodeKind): boolean {
  return SHARED_SOURCE_MODEL_KINDS.has(kind);
}

function sharedCardTitle(
  node: CanonicalNode,
  metadata: Record<string, unknown>,
  data: Record<string, unknown>
) {
  const titlePresentation = buildGraphNodeTitlePresentation({
    nodeName: node.name,
    pluginId: node.pluginId,
    kind: node.kind,
    metadata,
    data,
  });
  const title =
    node.pluginId === 'dvt.warehouse-source' && node.name !== node.id
      ? node.name
      : titlePresentation.title;
  return { title, technicalName: titlePresentation.technicalName };
}

function buildSharedSourceModelCard(
  node: CanonicalNode,
  data: Record<string, unknown>
): GraphNodeCardReadModel {
  const metadata = metadataOf(node);
  const isSource = node.kind.endsWith(':source');
  const presentationCopy = isCanvasNodePresentationCopy(data.presentationCopy)
    ? data.presentationCopy
    : null;
  const { title, technicalName } = sharedCardTitle(node, metadata, data);
  const locale = presentationCopy?.locale;
  const copy = resolveGraphNodeCardCopy(locale);
  const relationPath = resolveGraphNodeRelationPath(metadata, data);
  const authorityLabel = hasDbtCompatibilityMetadata(node)
    ? (stringValue(metadata.package) ?? stringValue(metadata.packageName))
    : null;
  return {
    title,
    titleDetail: buildTitleDetail(node),
    technicalName,
    subtitle: authorityLabel ?? relationPath ?? node.path ?? null,
    path: node.path ?? relationPath ?? null,
    kindLabel: inputNotice(data.presentationTruth, copy),
    accentTone: resolveNodeCardAccentTone(node),
    health: resolveNodeCardHealth(
      node,
      metadata,
      data,
      isSource
        ? { label: presentationCopy?.readyStatusLabel ?? copy.readyStatusLabel, tone: 'healthy' }
        : { label: presentationCopy?.draftStatusLabel ?? copy.draftStatusLabel, tone: 'neutral' }
    ),
    ...buildSharedSourceModelCardMetrics({ node, metadata, data, isSource, title, locale, copy }),
    sourceIdentity: buildGraphNodeSourceIdentity(node, metadata, title, locale),
  };
}

export const sharedSourceModelGraphNodeCardStrategy: GraphNodeCardStrategy = {
  id: 'shared-source-model-card',
  matches: (node) => isSharedSourceModelKind(node.kind),
  build: buildSharedSourceModelCard,
};
