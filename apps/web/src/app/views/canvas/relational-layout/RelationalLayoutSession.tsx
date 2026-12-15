/** Owned concern: discardable layout and disclosure shared by inspection and editing. */
import { useCanvasDisclosure } from '../useCanvasDisclosure';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import type { CardPosition } from '../canvasRelationalTreeGeometry';
import { useRelationalCardPlacement } from './useRelationalCardPlacement';
import { CANVAS_RELATIONAL_TREE_MIN_ZOOM } from '../canvasRelationalTreeViewport';
const EMPTY_POSITIONS: ReadonlyMap<string, CardPosition> = new Map();
function useLayout(
  layoutKey: string | undefined,
  initialPositions: ReadonlyMap<string, CardPosition>,
  onPositionsChange?: (positions: ReadonlyMap<string, CardPosition>) => void
) {
  const placement = useRelationalCardPlacement(initialPositions, onPositionsChange);
  const camera = useRef({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [minimumZoom, setMinimumZoom] = useState(CANVAS_RELATIONAL_TREE_MIN_ZOOM);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const disclosure = useCanvasDisclosure(layoutKey == null ? undefined : 'model:' + layoutKey);
  const toggleDetail = useCallback((id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  return {
    ...placement,
    expanded,
    toggleDetail,
    ...disclosure,
    toggleCompact: (compact: boolean | null) => {
      setExpanded(new Set());
      disclosure.setCompact(compact);
    },
    camera,
    zoom,
    setZoom,
    minimumZoom,
    setMinimumZoom,
  };
}
const LayoutContext = createContext<ReturnType<typeof useLayout> | null>(null);

export function RelationalLayoutSession({
  children,
  layoutKey,
  isolated = false,
  initialPositions = EMPTY_POSITIONS,
  onPositionsChange,
}: Readonly<{
  children: ReactNode;
  layoutKey?: string;
  isolated?: boolean;
  initialPositions?: ReadonlyMap<string, CardPosition>;
  onPositionsChange?: (positions: ReadonlyMap<string, CardPosition>) => void;
}>) {
  const parent = useContext(LayoutContext);
  return parent == null || isolated ? (
    <OwnedLayoutSession
      layoutKey={layoutKey}
      initialPositions={initialPositions}
      onPositionsChange={onPositionsChange}
    >
      {children}
    </OwnedLayoutSession>
  ) : (
    <>{children}</>
  );
}

function OwnedLayoutSession({
  children,
  layoutKey,
  initialPositions,
  onPositionsChange,
}: Readonly<{
  children: ReactNode;
  layoutKey?: string;
  initialPositions: ReadonlyMap<string, CardPosition>;
  onPositionsChange?: (positions: ReadonlyMap<string, CardPosition>) => void;
}>) {
  const value = useLayout(layoutKey, initialPositions, onPositionsChange);
  return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>;
}

export function useRelationalLayout() {
  const session = useContext(LayoutContext);
  if (session == null) throw new Error('Relational layout requires a layout session.');
  return session;
}
