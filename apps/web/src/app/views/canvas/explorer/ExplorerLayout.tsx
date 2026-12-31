/** Own the Explorer width once for the full height of the workspace. */
import { useContext, useLayoutEffect, useId, useRef, type ReactNode } from 'react';
import { ExplorerCollapse } from '../../../components/shell/workbenchContext';
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from '../../../components/ui/resizable';
import { useUiLayoutStore } from '../../../stores/uiLayoutStore';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { resolveCanvasExplorerCopy } from './canvasExplorerCopy';
import { useCanvasExplorerResize } from './useCanvasExplorerResize';
import styles from './CanvasExplorer.module.css';

export function useExplorerCollapse(onCollapse: () => void, visible: boolean) {
  const collapse = useContext(ExplorerCollapse);
  useLayoutEffect(() => {
    if (!collapse || !visible) return;
    collapse.current = onCollapse;
    return () => {
      if (collapse.current === onCollapse) collapse.current = null;
    };
  }, [collapse, visible, onCollapse]);
}

type LayoutProps = Readonly<{
  panel: ReactNode;
  children: ReactNode;
  onCollapse?: () => void;
}>;

export function ExplorerLayout({ panel, children, onCollapse }: LayoutProps): JSX.Element {
  const id = useId();
  const collapse = useRef<(() => void) | null>(null);
  const { mode, widthPercent } = useUiLayoutStore((state) => state.canvasExplorer);
  const dispatch = useUiLayoutStore((state) => state.dispatchCanvasExplorer);
  const expanded = mode === 'expanded';
  const dock = useCanvasExplorerResize({
    groupId: `${id}-panels`,
    expanded,
    widthPercent,
    onWidthChange: (size) => dispatch({ type: 'resize', widthPercent: size }),
    onCollapse: () => {
      const handle = onCollapse ?? collapse.current;
      if (handle) handle();
      else dispatch({ type: 'collapse' });
    },
  });
  const copy = resolveCanvasExplorerCopy(useApplicationLanguageStore((state) => state.language));
  return (
    <ExplorerCollapse.Provider value={collapse}>
      <ResizablePanelGroup
        data-explorer-layout="workbench"
        direction="horizontal"
        id={dock.groupId}
      >
        <ResizablePanel
          ref={dock.panelRef}
          id={`${id}-dock`}
          order={1}
          defaultSize={dock.size}
          minSize={dock.minSize}
          maxSize={dock.maxSize}
          collapsible
          onResize={dock.onResize}
          onCollapse={dock.onCollapse}
          className={expanded ? styles.dock : styles.hidden}
        >
          {panel}
        </ResizablePanel>
        <ResizableHandle
          aria-label={copy.resize}
          title={copy.resize}
          aria-orientation="vertical"
          disabled={!expanded}
          tabIndex={expanded ? 0 : -1}
          {...dock.handle}
          className={expanded ? dock.handle.className : styles.hidden}
        />
        <ResizablePanel
          id={`${id}-surface`}
          order={2}
          defaultSize={100 - dock.size}
          minSize={40}
          className={styles.surface}
        >
          {children}
        </ResizablePanel>
      </ResizablePanelGroup>
    </ExplorerCollapse.Provider>
  );
}
