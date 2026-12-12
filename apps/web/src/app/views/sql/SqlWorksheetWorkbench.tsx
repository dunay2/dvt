/** Stable Explorer/editor frame; output composition preserves Monaco identity. */
import type { ComponentProps, ReactNode } from 'react';
import { WorkbenchDocumentVisibility } from '../../components/workbench/WorkbenchDocumentVisibility';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasExplorerCopy } from '../canvas/explorer/canvasExplorerCopy';
import { CanvasExplorer } from '../canvas/explorer/CanvasExplorer';
import { SqlWorksheetExplorer } from './SqlWorksheetExplorer';
import styles from './SqlWorksheet.module.css';

type Props = Readonly<{
  explorerToggleId?: string;
  visible: boolean;
  explorer: ComponentProps<typeof SqlWorksheetExplorer>;
  children: ReactNode;
}>;

export function SqlWorksheetWorkbench({
  explorerToggleId,
  visible,
  explorer,
  children,
}: Props): JSX.Element {
  const copy = resolveCanvasExplorerCopy(useApplicationLanguageStore((state) => state.language));
  return (
    <div className={styles.workbench}>
      <WorkbenchDocumentVisibility.Provider value={visible}>
        <CanvasExplorer
          heading={{ label: copy.explorerTitle, contextLabel: copy.project }}
          explorerScope={explorer.scopeKey}
          openerId={explorerToggleId ?? 'sql-worksheet-explorer-toggle'}
          elements={<SqlWorksheetExplorer {...explorer} />}
        >
          <main className={styles.main}>{children}</main>
        </CanvasExplorer>
      </WorkbenchDocumentVisibility.Provider>
    </div>
  );
}
