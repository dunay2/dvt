/** Owned concern: project canonical graph primitives into React Flow nodes and edges. */
import { type Edge, type Node } from '@xyflow/react';

import { resolveNodeKindRegistration } from '../../plugins/nodeTypeRegistry';
import type { MergedNodeDecoration } from '../../plugins/contracts/NodeRendering';
import { buildGraphNodeCardReadModel } from '../../plugins/graph/graphNodeCardReadModel';
import type { GraphNodeCardStrategy } from '../../plugins/graph/graphNodeCardStrategyContracts';
import { createGraphFlowEdgeStyle, graphFlowPalette } from '../../plugins/graph/graphVisualTokens';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type {
  CanvasNodePortCompatibilityView,
  CanvasNodePortHandleKind,
} from '../../components/canvas/CanvasNodePortHandle';
import type { DbtNodeData } from '../../components/canvas/DbtNodeComponent';
import type { CanvasNodePortCompatibilityByDirection } from './canvasConnectionCompatibilityPresenter';
import { initialCanvasNodePosition } from './canvasNodePlacement';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import type { CanvasViewCopy } from './canvasCopy.types';
import type { CanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth.contract';
import { buildCanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth';
import { buildCanvasNodePresentationCopy } from './canvasNodePresentationCopy';
import { projectDbtModelColumnStates } from './canvasDbtModelColumnAuthoring';
import { isDbtCompatibleModel } from './canvasDbtAuthoringModel';
import type { CanvasDependencyEdgeData } from './canvasDependencyEdgeModel';
import {
  projectGraphNodeColumn,
  selectGraphNodeCardColumns,
} from './canvasGraphNodeColumnProjection';

type CanvasNodePosition = { x: number; y: number };
type MapCanonicalNodeToCanvasNodeArgs = {
  canonicalNode: CanonicalNode;
  index: number;
  showColumns: boolean;
  overlayDecoration?: MergedNodeDecoration | null;
  persistedPosition?: CanvasNodePosition;
  portCompatibility?: CanvasNodePortCompatibilityByDirection;
  frozen?: boolean;
  locale?: string;
  presentationTruth?: CanvasNodePresentationTruth;
};

function formatCompatibleNodeNames(compatibleNodeNames: readonly string[]): string {
  return compatibleNodeNames.join(', ');
}

function toPortCompatibilityView(
  compatibility: CanvasNodePortCompatibilityByDirection['source'],
  copy: CanvasViewCopy
): CanvasNodePortCompatibilityView {
  if (compatibility.state === 'available') {
    return {
      ...compatibility,
      description: `${copy.canvasNodePortCompatibleWithPrefix} ${formatCompatibleNodeNames(
        compatibility.compatibleNodeNames
      )}`,
    };
  }

  return {
    ...compatibility,
    description:
      compatibility.state === 'blocked'
        ? copy.canvasNodePortBlockedMessage
        : copy.canvasNodePortNoCompatibleNodesMessage,
  };
}

function toPortCompatibilityViewModel(
  compatibility: CanvasNodePortCompatibilityByDirection | undefined,
  copy: CanvasViewCopy
): DbtNodeData['portCompatibility'] {
  if (compatibility == null) {
    return undefined;
  }

  return {
    source: toPortCompatibilityView(compatibility.source, copy),
    target: toPortCompatibilityView(compatibility.target, copy),
  };
}

export function projectCanvasNodeAccessibleHealth<TData extends Record<string, unknown>>({
  node,
  canonicalNode,
  data,
  graphNodeCardStrategies,
}: Readonly<{
  node: Node<TData>;
  canonicalNode: CanonicalNode;
  data: TData;
  graphNodeCardStrategies: readonly GraphNodeCardStrategy[];
}>): Node<TData> {
  const projectAccessibleHealthLabel = (nextData: TData): string => {
    let healthLabel: string;

    try {
      healthLabel = buildGraphNodeCardReadModel(canonicalNode, nextData, graphNodeCardStrategies)
        .health.label;
    } catch {
      healthLabel = buildGraphNodeCardReadModel(canonicalNode, nextData).health.label;
    }

    return `${node.ariaLabel ?? canonicalNode.name}, ${healthLabel}`;
  };

  return {
    ...node,
    ariaLabel: projectAccessibleHealthLabel(data),
    data: {
      ...data,
      projectAccessibleHealthLabel,
    },
  };
}

function cardControlLabels(copy: CanvasViewCopy) {
  return {
    portLabels: {
      target: copy.canvasNodePortTargetLabel,
      source: copy.canvasNodePortSourceLabel,
    },
    contextMenuCopy: {
      editGroupLabel: copy.canvasNodeContextEditGroupLabel,
      propertiesLabel: copy.canvasNodeContextPropertiesLabel,
      duplicateLabel: copy.canvasNodeContextDuplicateLabel,
      selectForExecutionLabel: copy.canvasNodeContextSelectForExecutionLabel,
      deselectForExecutionLabel: copy.canvasNodeContextDeselectForExecutionLabel,
      dangerGroupLabel: copy.canvasNodeContextDangerGroupLabel,
      deleteLabel: copy.canvasNodeContextDeleteLabel,
    },
    executionSelectionCopy: {
      selectLabel: copy.canvasNodeContextSelectForExecutionLabel,
      deselectLabel: copy.canvasNodeContextDeselectForExecutionLabel,
    },
  };
}

function buildCardNode({
  node,
  position,
  showColumns,
  columns,
  truth,
  copy,
  locale,
}: Readonly<{
  node: CanonicalNode;
  position: CanvasNodePosition;
  showColumns: boolean;
  columns: ReturnType<typeof projectGraphNodeColumn>[];
  truth: CanvasNodePresentationTruth;
  copy: CanvasViewCopy;
  locale: string | undefined;
}>): Node<DbtNodeData> {
  const registration = resolveNodeKindRegistration(node.kind);
  const presentationCopy = buildCanvasNodePresentationCopy(copy, locale);
  const typeLabel = presentationCopy.kindLabels?.[node.kind] ?? registration.label;
  return {
    id: node.id,
    type: 'dbtNode',
    ariaLabel: copy.canvasNodeAccessibleLabelTemplate
      .replace('{name}', node.name)
      .replace('{kind}', typeLabel),
    position,
    data: {
      name: node.name,
      type: registration.label,
      pluginId: node.pluginId,
      pluginKind: node.kind,
      role: node.role,
      typeLabel,
      status: node.status,
      path: node.path,
      description: node.description,
      lastDuration: node.lastDuration,
      lastCost: node.lastCost,
      tags: node.tags,
      displayTags: node.tags.map((tag) => ({
        value: tag,
        label: tag === 'authoring' ? (presentationCopy.authoringTagLabel ?? tag) : tag,
      })),
      metadata: node.metadata == null ? undefined : { ...node.metadata },
      presentationTruth: truth,
      presentationCopy,
      columns,
      showColumns: showColumns || columns.length > 0,
      ...cardControlLabels(copy),
    },
  };
}

function visibleCardColumns(
  node: CanonicalNode,
  columns: CanvasNodePresentationTruth['columns']['visible']
) {
  return columns.map((column) =>
    projectGraphNodeColumn(
      column,
      column.selected ?? (node.kind !== 'dvt:transform' || column.provenance === 'declared')
    )
  );
}

export function mapCanonicalNodeToCanvasNode({
  canonicalNode,
  index,
  showColumns,
  overlayDecoration,
  persistedPosition,
  portCompatibility,
  frozen = false,
  locale,
  presentationTruth,
}: MapCanonicalNodeToCanvasNodeArgs): Node<DbtNodeData> {
  const truth =
    presentationTruth ??
    buildCanvasNodePresentationTruth({ node: canonicalNode, nodes: [canonicalNode], edges: [] });
  const cardColumns = selectGraphNodeCardColumns(truth);
  const columns = isDbtCompatibleModel(canonicalNode)
    ? projectDbtModelColumnStates(canonicalNode, cardColumns).map(({ column, output }) =>
        projectGraphNodeColumn(column, output)
      )
    : visibleCardColumns(canonicalNode, cardColumns);
  const copy = resolveCanvasViewCopy(locale);
  const node = buildCardNode({
    node: canonicalNode,
    position: persistedPosition ?? initialCanvasNodePosition(index),
    showColumns,
    columns,
    truth,
    copy,
    locale,
  });
  return {
    ...node,
    draggable: !frozen,
    data: {
      ...node.data,
      overlayDecoration: overlayDecoration ?? null,
      portCompatibility: toPortCompatibilityViewModel(portCompatibility, copy),
    },
  };
}

export function mapCanonicalEdgeToCanvasEdge(canonicalEdge: CanonicalEdge): Edge {
  const copy = resolveCanvasViewCopy();
  return createCanvasDirectionalEdge({
    id: canonicalEdge.id,
    source: canonicalEdge.sourceId,
    target: canonicalEdge.targetId,
    ariaLabel: copy.canvasEdgeAccessibleLabelTemplate
      .replace('{source}', canonicalEdge.sourceId)
      .replace('{target}', canonicalEdge.targetId),
  });
}

export function createCanvasDirectionalEdge({
  id,
  source,
  target,
  ariaLabel,
  data,
}: Readonly<{
  id: string;
  source: string;
  target: string;
  ariaLabel?: string;
  data?: CanvasDependencyEdgeData;
}>): Edge<CanvasDependencyEdgeData> {
  return {
    id,
    source,
    target,
    sourceHandle: 'source' satisfies CanvasNodePortHandleKind,
    targetHandle: 'target' satisfies CanvasNodePortHandleKind,
    ariaLabel,
    ...(data == null ? {} : { data }),
    type: 'dependency',
    animated: false,
    interactionWidth: graphFlowPalette.edgeInteractionWidth,
    style: createGraphFlowEdgeStyle(),
  };
}

export function createCanvasEdgeFromConnection(connection: {
  source: string;
  target: string;
}): Edge {
  return createCanvasDirectionalEdge({
    id: `${connection.source}->${connection.target}:${Date.now()}`,
    source: connection.source,
    target: connection.target,
  });
}

export function mapDroppedCanonicalNodeToCanvasNode(
  canonicalNode: CanonicalNode,
  position: { x: number; y: number },
  showColumns: boolean,
  locale?: string
): Node<DbtNodeData> {
  const truth = buildCanvasNodePresentationTruth({
    node: canonicalNode,
    nodes: [canonicalNode],
    edges: [],
  });
  const node = buildCardNode({
    node: canonicalNode,
    position,
    showColumns,
    truth,
    columns: visibleCardColumns(canonicalNode, truth.columns.visible),
    copy: resolveCanvasViewCopy(locale),
    locale,
  });
  const type = canonicalNode.metadata?.typeLabel;
  return typeof type === 'string' ? { ...node, data: { ...node.data, type } } : node;
}
