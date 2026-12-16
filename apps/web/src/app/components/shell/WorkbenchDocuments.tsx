/** Coordinate admitted document routes while leaving document state and commands with each editor. */
import {
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { Columns2 } from 'lucide-react';
import { useSessionContext } from '../../services/AppServicesContext';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { ProjectFileTabsProvider } from '../../views/code/ProjectFileTabs';
import { getSqlWorksheetScopeKey } from '../../views/sql/sqlWorksheet.types';
import { useSqlWorksheetTabs, WorksheetTabsContext } from '../../views/sql/useSqlWorksheetTabs';
import { WorkbenchNewDocument } from './WorkbenchNewDocument';
import { CanvasWorkspaceTopBarIdentity } from '../../views/canvas/CanvasWorkspaceTopBarIdentity';
import { isCanvasModelRouteEntry } from '../../views/canvas/CanvasCodeRouteEntry';
import { Button } from '../ui/button';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '../ui/resizable';
import { WorkbenchHeader } from './WorkbenchHeader';
import {
  ModelSqlDock,
  ExplorerSession,
  useExplorerSelection,
  ComparisonExplorer,
  DocumentForeground,
  DocumentVisible,
  SqlTabHost,
  WorkbenchActivation,
  type DocumentFamily,
  type ActivateDocument,
} from './workbenchContext';
import { workbenchLayoutKey } from './workbenchLayout';
import { useWorkbenchLayout } from './useWorkbenchLayout';
import { workbenchCopy } from './workbenchCopy';
import { usePanelMount } from './usePanelMount';
import styles from './WorkbenchDocuments.module.css';

type Documents = Readonly<Record<DocumentFamily, ReactNode> & { active: DocumentFamily }>;

export function WorkbenchDocuments(props: Documents): JSX.Element {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  const { principalId, userPermissions } = useAuthorizationStore();
  const identity = [
    principalId,
    scope.tenantId,
    scope.projectId,
    scope.environmentId,
    scope.targetAdapter,
  ];
  const storageKey = userPermissions.canExecuteSql ? workbenchLayoutKey(identity) : null;
  const key = JSON.stringify([
    ...identity,
    userPermissions.canExecuteSql,
    userPermissions.canViewSqlHistory,
    userPermissions.canBrowseFiles,
    userPermissions.canPersistGraphDraft,
    userPermissions.canListRuns,
    userPermissions.canRun,
  ]);
  return (
    <DocumentFrame
      key={key}
      {...props}
      storageKey={storageKey}
      scopeKey={getSqlWorksheetScopeKey(scope)}
    />
  );
}

function useDocumentActivation(active: DocumentFamily): ActivateDocument {
  const navigate = useNavigate();
  const location = useLocation();
  const pending = useRef<{ select: () => void; from: string } | null>(null);
  const intent = useRef(0);
  useLayoutEffect(() => {
    const request = pending.current;
    pending.current = null;
    if (request && location.state?.documentFrom === request.from) request.select();
    return () => {
      intent.current++;
    };
  }, [location]);
  return useCallback<ActivateDocument>(
    (family, select, prepare) => {
      const ticket = ++intent.current;
      if (active === family) return select?.();
      const reveal = (): void => {
        if (ticket !== intent.current) return;
        pending.current = select ? { select, from: location.key } : null;
        void navigate('/' + family, { state: { documentFrom: location.key } });
      };
      if (prepare) prepare(reveal);
      else reveal();
    },
    [active, location.key, navigate]
  );
}

function isButtonPress(event: SyntheticEvent<HTMLElement>): boolean {
  return event.target instanceof Element && event.target.closest('button') != null;
}

function usePaneActivation(family: DocumentFamily, foreground: boolean, visible: boolean) {
  const activate = useContext(WorkbenchActivation);
  const pointer = useRef(false);
  useLayoutEffect(() => {
    pointer.current = false;
  }, [foreground, visible]);
  if (foreground) return { 'data-route-document': '/' + family };
  if (!visible) return {};
  function select(event: SyntheticEvent<HTMLElement>): void {
    // Portals in the shared header, explorer and drawer are not pane interactions.
    if (event.target instanceof Node && event.currentTarget.contains(event.target))
      activate(family);
  }
  function release(): void {
    pointer.current = false;
  }
  return {
    onPointerDownCapture(event: SyntheticEvent<HTMLElement>) {
      pointer.current = true;
      // Let a button finish the action it displayed before the pane changes foreground.
      if (!isButtonPress(event)) select(event);
    },
    onClickCapture(event: SyntheticEvent<HTMLElement>) {
      if (isButtonPress(event)) select(event);
    },
    onPointerUpCapture: release,
    onPointerCancelCapture: release,
    onPointerLeave: release,
    onFocusCapture(event: SyntheticEvent<HTMLElement>) {
      if (!pointer.current) select(event);
    },
  };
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
  const location = useLocation();
  const activate = useDocumentActivation(active);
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
                    <CanvasWorkspaceTopBarIdentity
                      modelEntryPending={isCanvasModelRouteEntry(location.state)}
                    />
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
                  <ModelSqlDock.Provider value={layout.dock}>{canvas}</ModelSqlDock.Provider>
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
