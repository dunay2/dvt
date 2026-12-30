import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';

import {
  getCanvasDraftPresentationState,
  publishCanvasDraftPresentationState,
  resetCanvasDraftPresentationState,
} from './canvasDraftPresentationStore';
import { WorkbenchNewDocument } from '../../components/shell/WorkbenchNewDocument';
import CanvasViewport from './CanvasViewport';
import { CanvasPlacementIntent, type CanvasPlacementReceiver } from './canvasPlacementIntent';
import { DEFAULT_CANVAS_PALETTE_ID, type CanvasHexColor } from './canvasPalette';
import {
  getCanvasViewportRegistryMock as getRegistryMock,
  resetCanvasViewportNodeTypeRegistryTestAdapter,
} from './canvasViewportNodeTypeRegistryTestAdapter';
import {
  getCanvasViewportXyflowState as getXyflowState,
  resetCanvasViewportXyflowTestAdapter,
} from './canvasViewportXyflowTestAdapter';

export type CanvasViewportProps = React.ComponentProps<typeof CanvasViewport>;

export function getCanvasViewportRegistryMock(): ReturnType<typeof getRegistryMock> {
  return getRegistryMock();
}

export function getCanvasViewportXyflowState(): ReturnType<typeof getXyflowState> {
  return getXyflowState();
}

export function buildCanvasViewportProps(
  overrides?: Partial<CanvasViewportProps>
): CanvasViewportProps {
  return {
    canEditEdges: true,
    nodesWithImpact: [],
    edges: [],
    nodeTypes: {},
    gridSize: 24,
    canvasPalette: DEFAULT_CANVAS_PALETTE_ID as CanvasHexColor,
    canvasGridVisible: true,
    canvasGridColor: '#94a3b8',
    canvasSnapToGrid: false,
    viewport: null,
    onNodesChange: vi.fn(),
    onNodeDragStop: vi.fn(),
    onEdgesChange: vi.fn(),
    onConnect: vi.fn(),
    onReconnect: vi.fn(),
    onViewportChange: vi.fn(),
    onDrop: vi.fn(),
    onInspectNode: vi.fn(),
    onDragOver: vi.fn(),
    authoringNodeKinds: [],
    onCreateAuthoringNode: vi.fn(),
    importedNodeFocusIds: [],
    onImportedNodeFocusComplete: vi.fn(),
    canOpenCanvasSettings: false,
    onOpenCanvasSettings: vi.fn(),
    ...overrides,
  };
}

export function resetCanvasViewportHarnessState(): void {
  resetCanvasViewportXyflowTestAdapter();
  resetCanvasViewportNodeTypeRegistryTestAdapter();
}

export function createCanvasViewportHarness(): {
  container: HTMLDivElement;
  render: (props?: Partial<CanvasViewportProps>) => Promise<CanvasViewportProps>;
  unmount: () => void;
  placed: CanvasPlacementReceiver;
} {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const placement: React.MutableRefObject<CanvasPlacementReceiver | null> = { current: null };
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  resetCanvasViewportHarnessState();
  publishCanvasDraftPresentationState({
    ...getCanvasDraftPresentationState(),
    routeState: 'ready',
    routeReadiness: { status: 'complete', detail: 'Ready' },
  });

  return {
    container,
    placed: (id) => placement.current?.(id),
    render: async (props?: Partial<CanvasViewportProps>) => {
      const resolvedProps = buildCanvasViewportProps(props);
      await act(async () => {
        root.render(
          <>
            <WorkbenchNewDocument active="canvas" onNewSheet={vi.fn()} />
            <CanvasPlacementIntent.Provider value={placement}>
              <CanvasViewport {...resolvedProps} />
            </CanvasPlacementIntent.Provider>
          </>
        );
      });
      return resolvedProps;
    },
    unmount: () => {
      act(() => {
        root.unmount();
        resetCanvasDraftPresentationState();
      });
      container.remove();
      vi.clearAllMocks();
    },
  };
}
