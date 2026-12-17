/** Place retained SQL editor instances into resizable columns without recreating Monaco. */
import { DocumentForeground } from '../../components/shell/workbenchContext';
import { Fragment, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '../../components/ui/resizable';
import { TabsContent } from '../../components/ui/tabs';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { useWorksheetChanges } from './WorksheetCloseGuard';
import { SqlWorksheetEditorPane } from './SqlWorksheetEditorPane';
import { SqlWorksheetRecoveredEditor } from './SqlWorksheetRecoveredEditor';
import {
  initialSqlWorksheetLayout,
  isWorksheetDocument,
  type SqlWorksheetDocument,
  type SqlWorksheetLayout,
} from './sqlWorksheetLayout';
import { useWorkspaceSqlWorksheet } from './useWorkspaceSqlWorksheet';
import styles from './SqlWorksheet.module.css';

type Props = Readonly<{
  scope: WorkspaceScope;
  scopeKey: string;
  layout: SqlWorksheetLayout;
  workspace: ReturnType<typeof useWorkspaceSqlWorksheet>;
  show: boolean;
  onSelect: (id: string) => void;
}>;

type Destinations = Map<string, HTMLDivElement>;

function EditorColumns({
  layout,
  destinations,
}: Readonly<{ layout: SqlWorksheetLayout; destinations: Destinations }>) {
  return (
    <ResizablePanelGroup
      direction="horizontal"
      className={styles.documentColumns}
      data-slot="sql-worksheet-columns"
    >
      {layout.editors.map((id, index) => (
        <Fragment key={id}>
          {index > 0 && <ResizableHandle withHandle />}
          <ResizablePanel id={id} order={index} minSize={20}>
            <div
              className={styles.documentColumn}
              data-active={layout.active === id}
              data-slot="sql-worksheet-column"
              ref={(node) => {
                if (node == null) destinations.delete(id);
                else destinations.set(id, node);
              }}
            />
          </ResizablePanel>
        </Fragment>
      ))}
    </ResizablePanelGroup>
  );
}

function WorksheetDocumentHost({
  id,
  destinations,
  visible,
  onSelect,
  children,
}: Readonly<{
  id: string;
  destinations: Destinations;
  visible: boolean;
  onSelect: Props['onSelect'];
  children: ReactNode;
}>) {
  const [host] = useState(() => document.createElement('div'));
  const parking = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    host.className = styles.documentHost ?? '';
    const target = destinations.get(id) ?? parking.current;
    if (target != null && target !== host.parentElement) target.append(host);
  });

  return (
    <>
      <div hidden ref={parking} />
      {createPortal(
        <TabsContent
          forceMount
          hidden={!visible}
          value={id}
          className={styles.tabPanel}
          onFocusCapture={() => onSelect(id)}
        >
          {children}
        </TabsContent>,
        host
      )}
    </>
  );
}

function WorksheetScratchEditor({
  scope,
  scopeKey,
  visible,
  documentId,
}: Pick<Props, 'scope' | 'scopeKey'> & Readonly<{ visible: boolean; documentId: string }>) {
  const workspace = useWorkspaceSqlWorksheet(scopeKey, {
    readsHistory: false,
    surface: `sheet:${documentId}`,
  });
  useWorksheetChanges(documentId, workspace.worksheet.state.sql !== '');
  return <SqlWorksheetEditorPane {...{ scope, scopeKey, visible, documentId, workspace }} />;
}

function WorksheetDocument({
  tab,
  scope,
  scopeKey,
  workspace,
  visible,
}: Pick<Props, 'scope' | 'scopeKey' | 'workspace'> &
  Readonly<{ tab: SqlWorksheetDocument; visible: boolean }>) {
  const props = { scope, scopeKey, visible };
  if (tab.kind === 'primary') return <SqlWorksheetEditorPane {...props} workspace={workspace} />;
  if (tab.kind === 'scratch') return <WorksheetScratchEditor {...props} documentId={tab.id} />;
  if (workspace.principalId == null) return null;
  return (
    <SqlWorksheetRecoveredEditor
      {...props}
      principalId={workspace.principalId}
      copy={workspace.copy}
      executionId={tab.executionId}
    />
  );
}

export function SqlWorksheetDocuments({ layout, show, onSelect, ...props }: Props) {
  const foreground = useContext(DocumentForeground);
  const [destinations] = useState<Destinations>(() => new Map());
  const tabs = layout.tabs.filter((tab) => isWorksheetDocument(tab) && tab.kind !== 'primary');
  // Retain one closed auxiliary editor so Undo also restores its connection and cursor.
  const documents = [...initialSqlWorksheetLayout.tabs.filter(isWorksheetDocument), ...tabs];
  if (layout.lastClosed) documents.push(layout.lastClosed);
  return (
    <>
      <div hidden={!show} className={styles.tabPanel}>
        {layout.editors.length > 0 && <EditorColumns layout={layout} destinations={destinations} />}
      </div>
      {documents.filter(isWorksheetDocument).map((tab) => {
        const visible = show && layout.editors.includes(tab.id);
        return (
          <WorksheetDocumentHost
            key={tab.id}
            id={tab.id}
            visible={visible}
            destinations={destinations}
            onSelect={onSelect}
          >
            <DocumentForeground.Provider value={foreground && tab.id === layout.active}>
              <WorksheetDocument {...props} tab={tab} visible={visible} />
            </DocumentForeground.Provider>
          </WorksheetDocumentHost>
        );
      })}
    </>
  );
}
