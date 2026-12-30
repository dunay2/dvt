/** Compose the shared document header, explorer and resizable editor panes. */
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Columns2 } from 'lucide-react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { ProjectFileTabsProvider } from '../../views/code/ProjectFileTabs';
import { useSqlWorksheetTabs, WorksheetTabsContext } from '../../views/sql/useSqlWorksheetTabs';
import { hasActiveSqlWorksheetEditor } from '../../views/sql/sqlWorksheetLayout';
import { WorkbenchNewDocument } from './WorkbenchNewDocument';
import { CanvasWorkspaceTopBarIdentity } from '../../views/canvas/CanvasWorkspaceTopBarIdentity';
import { Button } from '../ui/button';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '../ui/resizable';
import { WorkbenchHeader } from './WorkbenchHeader';
import {
  ModelSqlDock,
  ExplorerSession,
  useExplorerSelection,
  ComparisonExplorer,
  ComparisonExplorerFallback,
  DocumentForeground,
  DocumentVisible,
  SqlTabHost,
  WorkbenchActivation,
  type DocumentFamily,
} from './workbenchContext';
import { useDocumentActivation, usePaneActivation } from './useWorkbenchActivation';
import { useWorkbenchScope } from './useWorkbenchScope';
import { useWorkbenchLayout } from './useWorkbenchLayout';
import { workbenchCopy } from './workbenchCopy';
import { usePanelMount } from './usePanelMount';
import styles from './WorkbenchDocuments.module.css';

type Documents = Readonly<Record<DocumentFamily, ReactNode> & { active: DocumentFamily }>;

export function WorkbenchDocuments(props: Documents): JSX.Element {
  const { instanceKey, storageKey, scopeKey } = useWorkbenchScope();
  return <DocumentFrame key={instanceKey} {...props} storageKey={storageKey} scopeKey={scopeKey} />;
}

function EditorPane({
  family,
  foreground,
  visible,
  size,
  minimum,
  children,
}: Readonly<{
  family: DocumentFamily;
  foreground: boolean;
  visible: boolean;
  size: number;
  minimum: number;
  children: ReactNode;
}>): JSX.Element {
  const activation = usePaneActivation(family, foreground, visible);
  const mounted = usePanelMount(visible, true);
  return (
    <ResizablePanel
      id={'workbench-' + family}
      order={family === 'canvas' ? 1 : 2}
      minSize={minimum}
      defaultSize={size}
      className={styles.pane}
      style={{ display: visible || family === 'canvas' ? 'flex' : 'none' }}
      {...(visible ? {} : { inert: '', 'aria-hidden': true })}
      data-document={family}
      {...activation}
    >
      <DocumentVisible.Provider value={visible}>
        <DocumentForeground.Provider value={foreground}>
          {mounted ? children : null}
        </DocumentForeground.Provider>
      </DocumentVisible.Provider>
    </ResizablePanel>
  );
}

function DocumentFrame({
  active,
  canvas,
  sql,
  storageKey,
  scopeKey,
}: Documents & { storageKey: string | null; scopeKey: string }): JSX.Element {
  const worksheet = useSqlWorksheetTabs(scopeKey);
  const [sqlTools, setSqlTools] = useState<HTMLDivElement | null>(null);
  const selection = useExplorerSelection();
  const header = useContext(WorkbenchHeader);
  const [explorer, setExplorer] = useState<HTMLDivElement | null>(null);
  const layout = useWorkbenchLayout(storageKey, explorer);
  const [sqlHost, setSqlHost] = useState<HTMLDivElement | null>(null);
  const slots = useMemo(() => ({ tabs: sqlHost, tools: sqlTools }), [sqlHost, sqlTools]);
  const { activate, modelEntryPending } = useDocumentActivation(active);
  const copy = workbenchCopy[useApplicationLanguageStore((state) => state.language)];
  const label = layout.split ? copy.single : copy.compare;
  const isCanvas = active === 'canvas';
  return (
    <ExplorerSession.Provider value={selection}>
      <ProjectFileTabsProvider>
        <WorkbenchActivation.Provider value={activate}>
          {header &&
            createPortal(
              <>
                <div className={styles.tabs}>
                  <DocumentForeground.Provider value={isCanvas}>
                    <CanvasWorkspaceTopBarIdentity modelEntryPending={modelEntryPending} />
                  </DocumentForeground.Provider>
                  <div ref={setSqlHost} data-background={isCanvas} />
                </div>
                <WorkbenchNewDocument
                  active={active}
                  onNewSheet={() => worksheet.dispatch({ type: 'newSheet' })}
                />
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
              </>,
              header
            )}
          <div
            ref={layout.host}
            className={styles.host}
            data-slot="workbench-documents"
            data-split={layout.split}
          >
            <div className={styles.explorer} ref={setExplorer} data-slot="comparison-explorer" />
            <ComparisonExplorer.Provider value={layout.split ? explorer : null}>
              <ResizablePanelGroup direction="horizontal" onLayout={layout.resize}>
                <EditorPane
                  family="canvas"
                  minimum={layout.minimum}
                  foreground={isCanvas}
                  visible={isCanvas || layout.split}
                  size={layout.left}
                >
                  <ComparisonExplorerFallback.Provider
                    value={!hasActiveSqlWorksheetEditor(worksheet.layout)}
                  >
                    <ModelSqlDock.Provider value={layout.dock}>{canvas}</ModelSqlDock.Provider>
                  </ComparisonExplorerFallback.Provider>
                </EditorPane>
                <ResizableHandle
                  id="workbench-divider"
                  aria-label={copy.divider}
                  disabled={!layout.split}
                  style={{ display: layout.split ? 'flex' : 'none' }}
                  withHandle
                />
                <EditorPane
                  family="sql"
                  minimum={layout.minimum}
                  foreground={!isCanvas}
                  visible={!isCanvas || layout.split}
                  size={100 - layout.left}
                >
                  <div
                    ref={layout.setSide}
                    hidden={!isCanvas}
                    className={styles.modelSql}
                    data-slot="workbench-model-sql"
                  />
                  <div className={styles.worksheet}>
                    <WorksheetTabsContext.Provider value={worksheet}>
                      <SqlTabHost.Provider value={slots}>{sql}</SqlTabHost.Provider>
                    </WorksheetTabsContext.Provider>
                  </div>
                </EditorPane>
              </ResizablePanelGroup>
            </ComparisonExplorer.Provider>
          </div>
        </WorkbenchActivation.Provider>
      </ProjectFileTabsProvider>
    </ExplorerSession.Provider>
  );
}
