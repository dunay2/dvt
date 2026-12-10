/** Owned concern: project Canvas nodes onto the existing governed data-sample query. */
import { useCallback, useMemo } from 'react';

import type { DbtNodeData } from '../../components/canvas/DbtNodeComponent';
import type { CanvasShellProps } from './canvasShell.types';
import { type CanvasSourceDataSampleTarget } from './canvasSourceDataSample';
import { useCanvasDataSample } from './useCanvasDataSample';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import { useCanvasTransformDataSample } from './useCanvasTransformDataSample';
import { useCanvasSourceDataSample } from './useCanvasSourceDataSample';
import { useCanvasDbtDataSample } from './useCanvasDbtDataSample';
import type { WorkspaceScope } from '../../ports/sessionContext';

export type CanvasNodeDataSampleProjection = Readonly<{
  canOpen: boolean;
  onOpen?: () => void;
  sourceMetricAvailability?: 'unavailable';
}>;

type CanvasNodeDataSampleArgs = Pick<
  CanvasShellProps,
  'canvasTransformDataSampleQuery' | 'warehouseSourceDataSampleQuery' | 'prepareModelPreview'
> &
  Readonly<{
    activeCanvasId: string | null;
    workspaceScope?: WorkspaceScope;
    canonicalNodes: readonly CanonicalNode[];
    canonicalEdges: readonly CanonicalEdge[];
    canEditModel: boolean;
    nodes: CanvasShellProps['graph']['nodesWithImpact'];
  }>;

export function useCanvasNodeDataSample({
  activeCanvasId,
  workspaceScope,
  canvasTransformDataSampleQuery,
  warehouseSourceDataSampleQuery,
  prepareModelPreview,
  canonicalNodes,
  canonicalEdges,
  canEditModel,
  nodes,
}: CanvasNodeDataSampleArgs): Readonly<{
  dataSampleTabs: ReturnType<typeof useCanvasDataSample>['dataSampleTabs'];
  projectNode: (nodeId: string, data: DbtNodeData) => CanvasNodeDataSampleProjection;
  openSource?: (
    nodeId: string,
    target: CanvasSourceDataSampleTarget,
    selectedFieldNames?: readonly string[]
  ) => void;
}> {
  const { dataSampleTabs, openDataSample, invalidateDataSample } = useCanvasDataSample();
  const projectDbt = useCanvasDbtDataSample({
    canvasId: activeCanvasId,
    scope: workspaceScope,
    nodes: canonicalNodes,
    openDataSample,
    invalidateDataSample,
  });
  const { openSource, projectSource } = useCanvasSourceDataSample({
    canvasId: activeCanvasId,
    nodes,
    query: warehouseSourceDataSampleQuery,
    openDataSample,
    invalidateDataSample,
  });
  const projectTransform = useCanvasTransformDataSample({
    canvasId: activeCanvasId,
    nodes: canonicalNodes,
    edges: canonicalEdges,
    query: canvasTransformDataSampleQuery,
    preparePreview: prepareModelPreview,
    canEditModel,
    openDataSample,
    invalidateDataSample,
  });
  const projectNode = useCallback(
    (nodeId: string, data: DbtNodeData): CanvasNodeDataSampleProjection => {
      const isNativeTransform = data.pluginKind === 'dvt:transform';
      const onOpen =
        projectDbt(nodeId) ??
        (isNativeTransform ? projectTransform(nodeId) : projectSource(nodeId));

      const sample = dataSampleTabs.find((tab) => tab.id === `data:${nodeId}`)?.dataSample;
      const sourceMetricAvailability =
        !isNativeTransform &&
        sample != null &&
        (sample.status === 'error' ||
          (sample.status === 'ready' && sample.sample.rows.length === 0))
          ? ('unavailable' as const)
          : undefined;
      return { canOpen: onOpen != null, onOpen, sourceMetricAvailability };
    },
    [projectDbt, projectSource, projectTransform, dataSampleTabs]
  );

  const refreshableTabs = useMemo(
    () =>
      dataSampleTabs.map((tab) => ({
        ...tab,
        onRefresh: projectRefresh(tab.id.slice('data:'.length), [
          projectDbt,
          projectTransform,
          projectSource,
        ]),
      })),
    [dataSampleTabs, projectDbt, projectSource, projectTransform]
  );
  return {
    dataSampleTabs: refreshableTabs,
    projectNode,
    openSource,
  };
}

function projectRefresh(
  nodeId: string,
  projectors: readonly ((id: string) => (() => void) | undefined)[]
): (() => void) | undefined {
  for (const project of projectors) {
    const refresh = project(nodeId);
    if (refresh != null) return refresh;
  }
  return undefined;
}
