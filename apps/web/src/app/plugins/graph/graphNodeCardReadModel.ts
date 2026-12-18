/** Owned concern: choose the strategy-owned graph node card projection. */
import { resolveCanvasModelIdentity } from '../../views/canvas/canvasModelIdentity';
import type { CanonicalNode } from '../../types/canonical';
import type { NodeRendererProps } from '../contracts/NodeRendering';
import { resolveNodeKindRegistration } from '../nodeTypeRegistry';
import { defaultGraphNodeCardStrategy } from './defaultGraphNodeCardStrategy';
import type { GraphNodeColumn, GraphNodeInputResourceView } from './graphNodeColumnContracts';
import { resolveGraphNodeColumnInteractionProps } from './graphNodeColumnInteractionProps';
import type {
  GraphNodeCardReadModel,
  GraphNodeCardStrategy,
} from './graphNodeCardStrategyContracts';
import type { GraphNodeCardViewProps } from './graphNodeCardViewContracts';
import { resolveGraphNodeTagActionProps } from './GraphNodeTagList';
import { readGraphNodeMaterializationControl } from './graphNodeMaterializationControl';
import { isCanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth.contract';
import {
  resolveSourceCardAppearance,
  type SourceCardAppearance,
} from '../../types/sourceCardAppearance';

export type {
  GraphNodeCardMetric,
  GraphNodeCardReadModel,
  GraphNodeSourceIdentity,
  GraphNodeCardStrategy,
} from './graphNodeCardStrategyContracts';

// Older plugin projections carry runtime observations among their summary fields.
const runtimeSummaryIds = new Set(['status', 'last-run', 'duration', 'warnings', 'cost']);

export function isRuntimeSummaryMetric(metric: { readonly id: string }): boolean {
  return runtimeSummaryIds.has(metric.id);
}

export function buildGraphNodeCardReadModel(
  node: CanonicalNode,
  data: Record<string, unknown>,
  strategies: readonly GraphNodeCardStrategy[] = []
): GraphNodeCardReadModel {
  return (
    strategies.find((strategy) => strategy.matches(node)) ?? defaultGraphNodeCardStrategy
  ).build(node, data);
}

function cardColumns({ node, data }: Readonly<NodeRendererProps>): readonly GraphNodeColumn[] {
  if (Array.isArray(data.columns)) return data.columns as readonly GraphNodeColumn[];
  const columns = node.metadata?.columns;
  return Array.isArray(columns) ? (columns as readonly GraphNodeColumn[]) : [];
}

function projectCardColumnSection(
  props: Readonly<NodeRendererProps>,
  supportsColumns: boolean
): GraphNodeCardViewProps['columnSection'] {
  const { node, data } = props;
  if (data.showColumns !== true) return null;
  const roleSupportsColumns = node.role === 'input' || node.role === 'transform';
  if (!supportsColumns && !roleSupportsColumns) return null;
  const columns = cardColumns(props);
  const inputResources = data.inputResources as GraphNodeInputResourceView | undefined;
  const columnInteractionProps = resolveGraphNodeColumnInteractionProps({
    nodeId: node.id,
    nodeRole: node.role,
    data,
  });
  const {
    columnPortDirections,
    columnDisclosureExpanded,
    onColumnDisclosureChange,
    onAutomapColumns,
    ...columnProps
  } = columnInteractionProps;
  if (columns.length === 0 && columnProps.expressionInputs.length === 0) {
    if (inputResources == null && columnProps.inputColumns == null) return null;
  }
  return {
    ...columnProps,
    inputResources,
    columns,
    outputState: isCanvasNodePresentationTruth(data.presentationTruth)
      ? data.presentationTruth.columns.state
      : undefined,
    portDirections: columnPortDirections,
    expanded: columnDisclosureExpanded,
    onDisclosureChange:
      onColumnDisclosureChange == null
        ? undefined
        : (expanded) => onColumnDisclosureChange(node.id, expanded),
    onAutomap: onAutomapColumns == null ? undefined : () => onAutomapColumns(node.id, columns),
  };
}

function isDisplayTag(tag: unknown): tag is Readonly<{ value: string; label: string }> {
  if (tag == null || typeof tag !== 'object') return false;
  return (
    typeof Reflect.get(tag, 'value') === 'string' && typeof Reflect.get(tag, 'label') === 'string'
  );
}

function projectCardActions({
  node,
  data,
}: Readonly<NodeRendererProps>): Pick<
  GraphNodeCardViewProps,
  | 'onOpenCode'
  | 'onChangeModelIcon'
  | 'onSelectTag'
  | 'getSelectTagLabel'
  | 'onOpenOperationalDetails'
> {
  const { onInspectNode, onChangeModelIcon, onOpenOperationalDetails } = data;
  return {
    onChangeModelIcon:
      typeof onChangeModelIcon === 'function'
        ? (value) => onChangeModelIcon(node.id, value)
        : undefined,
    ...resolveGraphNodeTagActionProps(data),
    onOpenCode:
      data.canOpenNodeCode !== false && typeof onInspectNode === 'function'
        ? () => onInspectNode(node.id, 'code')
        : undefined,
    onOpenOperationalDetails:
      typeof onOpenOperationalDetails === 'function'
        ? (detail, anchorElement) => onOpenOperationalDetails(detail, anchorElement)
        : undefined,
  };
}

export function projectGraphNodeCardViewProps(
  props: Readonly<NodeRendererProps>
): GraphNodeCardViewProps {
  const { node, selected, hovered, overlayDecoration, graphNodeCardStrategies, data } = props;
  const kindMeta = resolveNodeKindRegistration(node.kind);
  const tags = Array.isArray(data.displayTags)
    ? data.displayTags.filter(isDisplayTag)
    : node.tags.map((tag) => ({ value: tag, label: tag }));
  return {
    cardModel: buildGraphNodeCardReadModel(node, data, graphNodeCardStrategies),
    showOperationalMetrics: data.showOperationalMetrics === true,
    sourceCardAppearance:
      node.role === 'input'
        ? resolveSourceCardAppearance(
            data.sourceCardAppearance as Partial<SourceCardAppearance> | undefined
          )
        : undefined,
    materializationControl: readGraphNodeMaterializationControl(data.materializationControl),
    tags,
    groupedSources: data.groupedSources as GraphNodeCardViewProps['groupedSources'],
    columnSection: projectCardColumnSection(props, kindMeta.supportsColumns),
    icon: kindMeta.icon,
    modelIdentity: resolveCanvasModelIdentity(node) ?? undefined,
    borderClass: kindMeta.borderClass,
    selected,
    hovered,
    ...projectCardOverlay(overlayDecoration),
    ...projectCardActions(props),
  };
}

function projectCardOverlay(
  overlay: NodeRendererProps['overlayDecoration']
): Pick<GraphNodeCardViewProps, 'dimmed' | 'overlayStyle'> {
  const overlayStyle: NonNullable<GraphNodeCardViewProps['overlayStyle']> = {};
  if (overlay?.borderColor) overlayStyle.borderColor = overlay.borderColor;
  if (overlay?.backgroundColor) overlayStyle.backgroundColor = overlay.backgroundColor;
  return {
    dimmed: overlay?.dimmed ?? false,
    ...(Object.keys(overlayStyle).length > 0 ? { overlayStyle } : {}),
  };
}
