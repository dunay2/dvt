/**
 * Owned concern: build the panels concern of the route-owned Canvas shell contract.
 */
import type { CanvasShellPanelsBuilderArgs } from './canvasShellBuilder.types';
import type { CanvasShellPanels } from './canvasShell.types';
import { requirementContribution } from './CanvasFlowRequirements';

function normalizeCanvasKind(kind: string): string {
  return kind.trim().toLowerCase();
}

function resolveActiveCanvasAuthoringNodeKinds({
  routePresentation,
  userPermissions,
}: Pick<
  CanvasShellPanelsBuilderArgs,
  'routePresentation' | 'userPermissions'
>): CanvasShellPanels['authoringNodeKinds'] {
  if (!userPermissions.canEditEdges || routePresentation.canvasDocument == null) {
    return [];
  }

  const activeCanvasKind = normalizeCanvasKind(routePresentation.canvasDocument.kind);
  return (
    routePresentation.availableCanvasKinds.find(
      (registration) => normalizeCanvasKind(registration.kind) === activeCanvasKind
    )?.nodeKinds ?? []
  );
}

export function buildCanvasShellPanels({
  panelState,
  routePresentation,
  userPermissions,
}: CanvasShellPanelsBuilderArgs): CanvasShellPanels {
  const activeCanvas =
    routePresentation.canvasDocuments.find(
      (canvas) => canvas.id === routePresentation.activeCanvasId
    ) ?? null;
  const hasInspectorTarget = panelState.inspectorNode != null || panelState.inspectorTarget != null;

  return {
    authoringNodeKinds: resolveActiveCanvasAuthoringNodeKinds({
      routePresentation,
      userPermissions,
    }),
    activeCanvasId: routePresentation.activeCanvasId,
    activeCanvas,
    canvasDocuments: routePresentation.canvasDocuments,
    executionEnvironmentOptions: panelState.executionEnvironmentOptions,
    inspectorNode: panelState.inspectorNode,
    inspectorTarget: panelState.inspectorTarget ?? null,
    inspectorPreferredTabId: hasInspectorTarget ? panelState.inspectorPreferredTabId : null,
    inspectorPreferredTabRequestId: hasInspectorTarget
      ? panelState.inspectorPreferredTabRequestId
      : 0,
    inspectorGraphNodes: panelState.inspectorGraphNodes,
    inspectorGraphEdges: panelState.inspectorGraphEdges,
    inspectorAuthoring: {
      canEditNode: panelState.canEditInspectorNode,
      workspaceScope: routePresentation.workspaceScope,
      onApplyNodeDraft: panelState.applyInspectorNodeDraft,
      ...(panelState.canEditInspectorNode && panelState.setInstanceSource
        ? { onSetInstanceSource: panelState.setInstanceSource }
        : {}),
    },
    relationalTreeAuthoring: {
      canEditNode: userPermissions.canEditEdges,
      onApplyNodeDraft: panelState.applyNodeDraft,
    },
    inspectorWorkbenchContributions: requirementContribution(
      {
        activeCanvas,
        inspectorNode: panelState.inspectorNode,
        canEditNode: panelState.canEditInspectorNode,
      },
      panelState.planRunReadiness,
      panelState.flowRevision,
      panelState.persistedDraft?.revision
    ),
    activeRunId: panelState.activeRunId,
    registeredPlugins: panelState.registeredPlugins,
    runtimeCapabilities: panelState.runtimeCapabilities,
    userPermissions,
    importedNodeFocusIds: panelState.importedNodeFocusIds,
  };
}
