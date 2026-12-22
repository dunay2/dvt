/** Keep the pending recall in this project while the guarded Flow tab changes. */
import { createContext, useMemo, useState, type ReactNode } from 'react';
import type {
  CanvasShellCanvasCommands,
  CanvasShellGraph,
  CanvasShellGraphCommands,
  CanvasShellChromeState,
  CanvasShellChromeCommands,
  CanvasShellPanels,
} from '../canvasShell.types';
import type { useCanvasCardDensity } from '../CanvasCardDensity';
import type { FlowView } from '@dvt/contracts';

export type FlowRecall = Readonly<{
  principal: string;
  view: FlowView;
  path: string;
  revision?: string;
  digest?: string;
}>;
export type ViewOwner = Readonly<{
  panels: Pick<CanvasShellPanels, 'activeCanvasId'> &
    Readonly<{ canvasDocuments: readonly Readonly<{ id: string }>[] }>;
  graph: Pick<
    CanvasShellGraph,
    | 'nodesWithImpact'
    | 'canvasPalette'
    | 'canvasGridColor'
    | 'gridSize'
    | 'canvasGridVisible'
    | 'canvasSnapToGrid'
  >;
  graphCommands: Pick<CanvasShellGraphCommands, 'onNodesChange' | 'onViewportChange'>;
  chromeState: Pick<CanvasShellChromeState, 'impactOverlayEnabled' | 'columnLevelLineageEnabled'>;
  chromeCommands: Pick<
    CanvasShellChromeCommands,
    | 'onToggleImpact'
    | 'onToggleColumns'
    | 'onToggleGridVisible'
    | 'onToggleSnapToGrid'
    | 'onCanvasPaletteChange'
    | 'onGridColorChange'
    | 'onGridSizeChange'
  >;
  onSelectCanvas?: CanvasShellCanvasCommands['onSelectCanvas'];
}>;
export type Target = Readonly<{
  owner: ViewOwner;
  pending?: FlowRecall;
  recall: (view?: FlowRecall) => void;
}>;
export const FlowViewProjectContext = createContext<Target | null>(null);
export const FlowViewDensityContext = createContext<ReturnType<typeof useCanvasCardDensity> | null>(
  null
);

export function FlowViewProject({
  owner,
  children,
}: Readonly<{ owner: ViewOwner; children: ReactNode }>) {
  const [pending, recall] = useState<FlowRecall>();
  const value = useMemo(() => ({ owner, pending, recall }), [owner, pending]);
  return (
    <FlowViewProjectContext.Provider value={value}>{children}</FlowViewProjectContext.Provider>
  );
}
