/** Stable Explorer/editor frame; output composition preserves Monaco identity. */
import type { ComponentProps, ReactNode } from 'react';
import { CanvasExplorer } from '../canvas/explorer/CanvasExplorer';
import { SqlWorksheetExplorer } from './SqlWorksheetExplorer';
import styles from './SqlWorksheet.module.css';

type Props = Readonly<{
  explorerToggleId?: string;
  explorer: ComponentProps<typeof SqlWorksheetExplorer>;
  children: ReactNode;
}>;

export function SqlWorksheetWorkbench({
  explorerToggleId,
  explorer,
  children,
}: Props): JSX.Element {
  return (
    <div className={styles.workbench}>
      <CanvasExplorer
        openerId={explorerToggleId ?? 'sql-worksheet-explorer-toggle'}
        elements={<SqlWorksheetExplorer {...explorer} />}
      >
        <main className={styles.main}>{children}</main>
      </CanvasExplorer>
    </div>
  );
}
