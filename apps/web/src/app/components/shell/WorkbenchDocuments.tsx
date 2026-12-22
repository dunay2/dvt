/** Compose the shared document header, explorer and resizable editor panes. */
import { useMemo, useState, type ReactNode } from 'react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { ProjectFileTabsProvider } from '../../views/code/ProjectFileTabs';
import { useSqlWorksheetTabs, WorksheetTabsContext } from '../../views/sql/useSqlWorksheetTabs';
import { hasActiveSqlWorksheetEditor } from '../../views/sql/sqlWorksheetLayout';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '../ui/resizable';
import { ProjectFlowNavigation } from '../../views/canvas/CanvasWorkspaceTopBarIdentity';
import { ExplorerLayout } from '../../views/canvas/explorer/ExplorerLayout';
import { WorkbenchDocumentStrip, WorkbenchHeader } from './WorkbenchHeader';
import {
  ModelSqlDock,
  ExplorerSession,
  useExplorerSelection,
  ComparisonExplorer,
  WorkbenchExplorerHost,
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
  const [header, setHeader] = useState<HTMLDivElement | null>(null);
  const [explorer, setExplorer] = useState<HTMLDivElement | null>(null);
  const layout = useWorkbenchLayout(storageKey);
  const [sqlHost, setSqlHost] = useState<HTMLDivElement | null>(null);
  const slots = useMemo(() => ({ tabs: sqlHost, tools: sqlTools }), [sqlHost, sqlTools]);
  const { activate, modelEntryPending } = useDocumentActivation(active);
  const copy = workbenchCopy[useApplicationLanguageStore((state) => state.language)];
  const isCanvas = active === 'canvas';
  return (
    <ExplorerSession.Provider value={selection}>
      <ProjectFileTabsProvider>
        <WorkbenchActivation.Provider value={activate}>
          <ProjectFlowNavigation foreground={isCanvas}>
            <ExplorerLayout
              panel={
                <div
                  className={styles.placement}
                  ref={setExplorer}
                  data-slot="comparison-explorer"
                />
              }
            >
              <div
                ref={layout.host}
                className={styles.host}
                data-slot="workbench-documents"
                data-split={layout.split}
              >
                <WorkbenchDocumentStrip
                  active={active}
                  modelEntryPending={modelEntryPending}
                  onNewSheet={() => worksheet.dispatch({ type: 'newSheet' })}
                  setSqlHost={setSqlHost}
                  setSqlTools={setSqlTools}
                  setHeader={setHeader}
                  layout={layout}
                />
                <WorkbenchHeader.Provider value={header}>
                  <WorkbenchExplorerHost.Provider value={explorer}>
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
                            <ModelSqlDock.Provider value={layout.dock}>
                              {canvas}
                            </ModelSqlDock.Provider>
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
                  </WorkbenchExplorerHost.Provider>
                </WorkbenchHeader.Provider>
              </div>
            </ExplorerLayout>
          </ProjectFlowNavigation>
        </WorkbenchActivation.Provider>
      </ProjectFileTabsProvider>
    </ExplorerSession.Provider>
  );
}
