/** Owned concern: render canonical Canvas nodes with plugin decorations and governed node-shell gestures. */
import { useUpdateNodeInternals, type Node, type NodeProps } from '@xyflow/react';
import { memo, useCallback, type DragEvent } from 'react';
import { CanvasNodeDataAction } from './CanvasNodeDataAction';

import type { MergedNodeDecoration } from '../../plugins/contracts/NodeRendering';
import { FallbackNodeRenderer } from '../../plugins/FallbackNodeRenderer';
import { PluginContributionBoundary } from '../../plugins/PluginContributionBoundary';
import type { RuntimeCapabilities } from '../../plugins/registry';
import { useSourceBindingAction } from './sourceBindingContext';
import type { CoreNodeRole, PluginNodeKind } from '../../types/canonical';
import { DbtNodeType, NodeStatus } from '../../types/dbt';
import {
  CANVAS_WORKSPACE_RESOURCE_DRAG_MIME_TYPE,
  parseCanvasWorkspaceResourceDragPayload,
} from '../canvasWorkspaceExplorerModel';
import { CanvasNodeBadgeOverlay } from './CanvasNodeBadgeOverlay';
import { CanvasNodeShell } from './CanvasNodeShell';
import type { CanvasNodePortCompatibilityView } from './CanvasNodePortHandle';
import type { CanvasNodePresentationCopy } from './canvasNodePresentationCopy.contract';
import type { CanvasNodePresentationTruth } from './canvasNodePresentationTruth.contract';
import type {
  GraphNodeColumn,
  GraphNodeInputMapping,
  GraphNodeColumnFunctionApplyResult,
  GraphNodeColumnPortDirection,
  GraphNodeColumnPortIdentity,
  GraphNodeInputResourceView,
  GraphNodeStructuredFieldIdentity,
} from '../../plugins/graph/graphNodeColumnContracts';
import type { CanvasNodeContextMenuCopy } from './canvasNodeContextMenuModel';
import { projectCanvasNodeFlowAdapter } from './canvasNodeFlowAdapterProjection';
import { graphColumnTransferTarget } from '../../plugins/graph/graphColumnTransfer';

// ---------------------------------------------------------------------------
// Canvas node data
//
// The name is transitional because the active canvas controller still imports
// this file under its historical path. The shape is now shell-owned and
// renderer-agnostic.
// ---------------------------------------------------------------------------

export interface DbtNodeData extends Record<string, unknown> {
  name: string;
  type?: DbtNodeType | string;
  pluginId?: string;
  pluginKind?: PluginNodeKind;
  role?: CoreNodeRole;
  typeLabel?: string;
  status: NodeStatus;
  lastDuration?: number;
  lastCost?: number;
  /** Plugin-projected overlay decoration. */
  overlayDecoration?: MergedNodeDecoration | null;
  showColumns?: boolean;
  showOperationalMetrics?: boolean;
  sourceCardAppearance?: import('../../types/sourceCardAppearance').SourceCardAppearance;
  columns?: GraphNodeColumn[];
  inputResources?: GraphNodeInputResourceView;
  tags?: string[];
  displayTags?: Array<{ value: string; label: string }>;
  path?: string;
  description?: string;
  metadata?: Record<string, unknown>;
  presentationTruth?: CanvasNodePresentationTruth;
  presentationCopy?: CanvasNodePresentationCopy;
  activeRunId?: string | null;
  runStatusByNodeId?: ReadonlyMap<string, string>;
  projectAccessibleHealthLabel?: (data: DbtNodeData) => string;
  canvasKind?: string;
  runtimeCapabilities?: RuntimeCapabilities;
  canMutateGraph?: boolean;
  canRemovePlacement?: boolean;
  selectedForExecution?: boolean;
  onInspectNode?: (
    nodeId: string,
    preferredTabId?: 'general' | 'columns' | 'inputs-outputs' | 'tests' | 'code' | null
  ) => void;
  onOpenNode?: (nodeId: string) => void;
  onSelectNode?: (nodeId: string) => void;
  onOpenSourceDataSample?: (nodeId: string) => void;
  dataActionLabel?: string;
  sourceMetricAvailability?: 'unavailable';
  canOpenNodeCode?: boolean;
  onDuplicateNode?: (nodeId: string) => void;
  onRemoveNode?: (nodeId: string) => void;
  onToggleNodeSelection?: (nodeId: string, shouldSelect: boolean) => void;
  onAttachSchemaToNode?: (nodeId: string, schemaName: string) => void;
  portLabels?: Readonly<{
    target: string;
    source: string;
  }>;
  portCompatibility?: Readonly<{
    target: CanvasNodePortCompatibilityView;
    source: CanvasNodePortCompatibilityView;
  }>;
  contextMenuCopy?: CanvasNodeContextMenuCopy;
  executionSelectionCopy?: Readonly<{ selectLabel: string; deselectLabel: string }>;
  columnDisclosureExpanded?: boolean;
  activeColumnHandleId?: string | null;
  onColumnPortActivate?: (identity: GraphNodeColumnPortIdentity) => void;
  onMapCanvasInput?: (identity: GraphNodeInputMapping) => void;
  onRemoveCanvasInput?: (identity: GraphNodeInputMapping) => void;
  columnPortDirections?: readonly GraphNodeColumnPortDirection[];
  onColumnDisclosureChange?: (nodeId: string, expanded: boolean) => void;
  onColumnLayoutChange?: () => void;
  onAutomapColumns?: (nodeId: string, columns: readonly GraphNodeColumn[]) => void;
  onApplyCanvasStructuredField?: (
    identity: GraphNodeStructuredFieldIdentity
  ) => GraphNodeColumnFunctionApplyResult;
}

type DbtFlowNode = Node<DbtNodeData, 'dbtNode'>;

function DbtNodeComponent(props: NodeProps<DbtFlowNode>) {
  const data = props.data as DbtNodeData;
  const { id, selected } = props;
  const updateNodeInternals = useUpdateNodeInternals();
  const handleColumnLayoutChange = useCallback(
    () => updateNodeInternals(id),
    [id, updateNodeInternals]
  );
  const rebind = useSourceBindingAction(id);
  const projection = projectCanvasNodeFlowAdapter({
    rebind,
    nodeId: id,
    data,
    selected,
    onColumnLayoutChange: handleColumnLayoutChange,
  });

  const handleSchemaResourceDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (
      !projection.canAttachSchema ||
      !Array.from(event.dataTransfer.types).includes(CANVAS_WORKSPACE_RESOURCE_DRAG_MIME_TYPE)
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleSchemaResourceDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!projection.canAttachSchema) {
      return;
    }

    const payload = parseCanvasWorkspaceResourceDragPayload(
      event.dataTransfer.getData(CANVAS_WORKSPACE_RESOURCE_DRAG_MIME_TYPE)
    );
    if (payload == null) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    projection.attachSchema(payload.schemaName);
  };

  const Renderer = projection.Renderer;
  const fieldTransfer = graphColumnTransferTarget({
    nodeId: id,
    onInputMapping: projection.onInputMapping,
  });

  return (
    <CanvasNodeShell
      selected={selected}
      contextMenuModel={projection.contextMenuModel}
      shouldShowSourceHandle={projection.shouldShowSourceHandle}
      shouldShowTargetHandle={projection.shouldShowTargetHandle}
      sourceHandleTone={projection.portTone}
      targetHandleTone={projection.portTone}
      sourcePortLabel={data.portLabels?.source}
      targetPortLabel={data.portLabels?.target}
      sourcePortCompatibility={data.portCompatibility?.source}
      targetPortCompatibility={data.portCompatibility?.target}
      onContextMenuAction={projection.runAction}
      onSelectNode={projection.selectNode}
      onOpenNode={projection.openNode}
      reserveDataAction={data.role === 'input' || data.role === 'transform'}
      dataAction={
        !data.dataActionLabel || data.onOpenSourceDataSample == null ? null : (
          <CanvasNodeDataAction
            label={data.dataActionLabel}
            onExecute={() => data.onOpenSourceDataSample?.(id)}
          />
        )
      }
      onDragOver={(event) => {
        fieldTransfer.onDragOver(event);
        if (!event.defaultPrevented) handleSchemaResourceDragOver(event);
      }}
      onDrop={(event) => {
        fieldTransfer.onDrop(event);
        if (!event.defaultPrevented) handleSchemaResourceDrop(event);
      }}
    >
      <PluginContributionBoundary
        resetKey={`${id}:renderer:${projection.canonicalNode.pluginId}:${projection.canonicalNode.kind}`}
        fallback={<FallbackNodeRenderer {...projection.rendererProps} />}
      >
        <Renderer {...projection.rendererProps} />
      </PluginContributionBoundary>
      {projection.badges.map((badge, index) => (
        <PluginContributionBoundary
          key={`${badge.position}-${badge.text ?? badge.tooltip ?? index}`}
          resetKey={`${id}:badge:${badge.position}:${badge.text ?? badge.tooltip ?? index}`}
          fallback={null}
        >
          <CanvasNodeBadgeOverlay badge={badge} />
        </PluginContributionBoundary>
      ))}
    </CanvasNodeShell>
  );
}

export default memo(DbtNodeComponent);
