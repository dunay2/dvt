/** Apply persisted settings once per document entry or explicit restore. Subsequent camera moves stay local. */
import { useCallback, useLayoutEffect, useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import type { useCanvasCardDensity } from '../CanvasCardDensity';
import { applyLayout, captureLayout, type ViewOwner } from './flowLayout';

export type Density = ReturnType<typeof useCanvasCardDensity>;
export type LayoutSession = Readonly<{
  owner: ViewOwner;
  identity: string;
  restored?: string | undefined;
}>;

function currentLayout(session: LayoutSession | null) {
  if (!session) return null;
  const { activeCanvas, activeCanvasId } = session.owner.panels;
  return activeCanvas?.id === activeCanvasId ? activeCanvas?.layout : null;
}

export function useFlowLayout(session: LayoutSession | null, density: Density) {
  const { getViewport, setViewport } = useReactFlow();
  const applied = useRef<string>();
  const layout = currentLayout(session);
  const token = session ? JSON.stringify([session.identity, session.restored, layout]) : '';
  useLayoutEffect(() => {
    if (!layout || !session) {
      applied.current = undefined;
      return;
    }
    if (token === applied.current) return;
    applied.current = token;
    applyLayout(session.owner, density, layout);
    void setViewport(layout.viewport, { duration: 0 });
  }, [density, layout, session, setViewport, token]);
  return useCallback(() => {
    if (!session) return null;
    return captureLayout(session.owner, density, getViewport());
  }, [density, getViewport, session]);
}
