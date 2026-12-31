/** Document controls and the return link belong to the editor column. */
import { createContext, type RefCallback } from 'react';
import { Columns2 } from 'lucide-react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasWorkspaceTopBarIdentity } from '../../views/canvas/CanvasWorkspaceTopBarIdentity';
import { Button } from '../ui/button';
import { WorkbenchNewDocument } from './WorkbenchNewDocument';
import { DocumentForeground, type DocumentFamily } from './workbenchContext';
import type { useWorkbenchLayout } from './useWorkbenchLayout';
import { workbenchCopy } from './workbenchCopy';
import styles from './WorkbenchDocuments.module.css';

export const WorkbenchHeader = createContext<HTMLDivElement | null>(null);

type StripProps = Readonly<{
  active: DocumentFamily;
  modelEntryPending: boolean;
  onNewSheet: () => void;
  setSqlTools: RefCallback<HTMLDivElement>;
  setSqlHost: RefCallback<HTMLDivElement>;
  setHeader: RefCallback<HTMLDivElement>;
  layout: Pick<ReturnType<typeof useWorkbenchLayout>, 'canSplit' | 'split' | 'toggle'>;
}>;

export function WorkbenchDocumentStrip({
  active,
  modelEntryPending,
  onNewSheet,
  setSqlTools,
  setSqlHost,
  setHeader,
  layout,
}: StripProps): JSX.Element {
  const copy = workbenchCopy[useApplicationLanguageStore((state) => state.language)];
  const label = layout.split ? copy.single : copy.compare;
  const isCanvas = active === 'canvas';
  return (
    <div data-slot="workbench-document-strip" className={styles.strip}>
      <div className={styles.tabs}>
        <DocumentForeground.Provider value={isCanvas}>
          <CanvasWorkspaceTopBarIdentity modelEntryPending={modelEntryPending} />
        </DocumentForeground.Provider>
        <div ref={setSqlHost} data-background={isCanvas} />
      </div>
      <WorkbenchNewDocument active={active} onNewSheet={onNewSheet} />
      <div ref={setSqlTools} className={styles.tools} />
      {layout.canSplit && (
        <Button
          variant="ghost"
          size="icon"
          className={styles.compare}
          data-slot="workbench-compare"
          aria-label={label}
          title={label}
          aria-pressed={layout.split}
          onClick={layout.toggle}
        >
          <Columns2 aria-hidden="true" />
        </Button>
      )}
      <div ref={setHeader} className={styles.tools} />
    </div>
  );
}
