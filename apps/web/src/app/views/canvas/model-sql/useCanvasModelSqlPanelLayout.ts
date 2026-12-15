/** Synchronize the SQL disclosure with the existing resizable presentation panel. */
import { useContext, useLayoutEffect, useRef, type RefObject } from 'react';
import { ModelSqlDock } from '../../../components/shell/workbenchContext';
import type { ImperativePanelHandle } from '../../../components/ui/resizable';

export function useCanvasModelSqlPanelLayout(
  open: boolean,
  active: boolean
): {
  sqlPanelRef: RefObject<ImperativePanelHandle>;
  sqlDestination: HTMLDivElement | null;
} {
  const dock = useContext(ModelSqlDock);
  const sqlDestination = open && active ? (dock?.side ?? null) : null;
  const sqlPanelRef = useRef<ImperativePanelHandle>(null);
  const below = open && sqlDestination == null;
  useLayoutEffect(() => {
    if (below) sqlPanelRef.current?.resize(35);
    else sqlPanelRef.current?.collapse();
  }, [below]);
  return { sqlPanelRef, sqlDestination };
}
