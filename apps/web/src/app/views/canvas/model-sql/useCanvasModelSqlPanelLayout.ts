/** Synchronize the SQL disclosure with the existing resizable presentation panel. */
import { useContext, useLayoutEffect, useRef, type RefObject } from 'react';
import { DocumentForeground, ModelSqlDock } from '../../../components/shell/workbenchContext';
import type { ImperativePanelHandle } from '../../../components/ui/resizable';

export function useCanvasModelSqlPanelLayout(
  open: boolean,
  active: boolean
): {
  sqlPanelRef: RefObject<ImperativePanelHandle>;
  sqlDestination: HTMLDivElement | null;
  sqlVisible: boolean;
} {
  const dock = useContext(ModelSqlDock);
  const foreground = useContext(DocumentForeground);
  const sqlDestination = open && active ? (dock?.side ?? null) : null;
  const sqlPanelRef = useBottomSqlPanel(open && sqlDestination == null);
  return { sqlPanelRef, sqlDestination, sqlVisible: open && foreground };
}

function useBottomSqlPanel(below: boolean): RefObject<ImperativePanelHandle> {
  const sqlPanelRef = useRef<ImperativePanelHandle>(null);
  useLayoutEffect(() => {
    if (below) sqlPanelRef.current?.resize(35);
    else sqlPanelRef.current?.collapse();
  }, [below]);
  return sqlPanelRef;
}
