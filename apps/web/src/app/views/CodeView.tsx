/** Owned concern: compose scoped file inspection, references and accepted-file metadata. */
import { FileCode2, PanelRight } from 'lucide-react';
import type { DbtProjectGraphProjection } from '@dvt/contracts';
import { forwardRef, useCallback, useImperativeHandle, useId, useRef, useState } from 'react';

import { usePublishedRouteBootstrap } from '../bootstrap/usePublishedRouteBootstrap';
import { ViewHeader } from '../components/domain';
import { Button } from '../components/ui/button';
import {
  RouteWorkbenchFrame,
  routeWorkbenchHeaderBandClassName,
} from '../components/workbench/RouteWorkbenchFrame';
import { useCodeViewFiles, type CodeViewFileScope } from './code/useCodeViewFiles';
import { CANVAS_ROUTE_ID } from './canvas/canvasDraftPresentationStore';
import { deriveCodeRouteBootstrapPresentation } from './code/codeRouteBootstrap';
import {
  CodeRouteEmptyStateView,
  CodeRouteErrorStateView,
  CodeRouteLoadingStateView,
} from './code/CodeStateViews';
import { resolveCodeViewCopy, resolveCodeInlineReferenceCopy } from './code/codeViewCopy';
import { CodeReferenceDetails } from './code/CodeReferenceDetails';
import type { CodeInlineReferenceDetail } from './code/codeInlineReferences';
import { CodeFileHistoryPanel } from './code/CodeFileHistoryPanel';
import { CodeWorkspaceFileProperties } from './code/CodeWorkspaceFileProperties';
import { hasCodeWorkspaceFiles } from './code/codeViewFileSelection';
import FileTreePanel from './code/FileTreePanel';
import type { WorkspaceFileSaveReceipt } from '../ports/workspace';
import { type CodeWorkingTreeReconciliationOutcome } from './code/codeWorkingTreeSyncModel';
import { useApplicationLanguageStore } from '../stores/applicationLanguageStore';
import { WorkspaceFileCodeEditor } from './code/WorkspaceFileCodeEditor';

export type { CodeViewFileScope } from './code/useCodeViewFiles';
export type CodeViewHandle = Readonly<{
  flush: () => Promise<boolean>;
}>;

export type CodeViewProps = Readonly<{
  publishRouteBootstrap?: boolean;
  routeBootstrapId?: string;
  fileScope?: CodeViewFileScope;
  initialPath?: string;
  fileSelectionRequest?: Readonly<{ path: string }>;
  presentation?: 'default' | 'project-workspace';
  dbtProject?: DbtProjectGraphProjection;
  reconcilePersistedFile?: (
    receipt: WorkspaceFileSaveReceipt
  ) => Promise<CodeWorkingTreeReconciliationOutcome>;
}>;

function useCodeReferenceInspection() {
  const [inspectedReference, setInspectedReference] = useState<CodeInlineReferenceDetail>();
  const referenceOpener = useRef<HTMLElement | null>(null);
  const inspectReference = useCallback(function inspectCodeReference(
    reference: CodeInlineReferenceDetail | undefined
  ) {
    if (reference != null) {
      referenceOpener.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    setInspectedReference(reference);
  }, []);
  const closeReference = useCallback(function closeCodeReference() {
    setInspectedReference(undefined);
    if (referenceOpener.current?.isConnected) referenceOpener.current.focus();
  }, []);

  return { inspectedReference, setInspectedReference, inspectReference, closeReference };
}

const CodeView = forwardRef<CodeViewHandle, CodeViewProps>(function CodeView(
  {
    publishRouteBootstrap = true,
    routeBootstrapId = CANVAS_ROUTE_ID,
    fileScope,
    initialPath,
    fileSelectionRequest,
    presentation = 'default',
    dbtProject,
    reconcilePersistedFile,
  }: CodeViewProps = {},
  ref
) {
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCodeViewCopy(applicationLanguage);
  const inlineCopy = resolveCodeInlineReferenceCopy(applicationLanguage);
  const isProjectWorkspace = presentation === 'project-workspace';
  const [propertiesOpen, setPropertiesOpen] = useState(true);
  const [fileHistoryHost, setFileHistoryHost] = useState<HTMLDivElement | null>(null);
  const { inspectedReference, setInspectedReference, inspectReference, closeReference } =
    useCodeReferenceInspection();
  const propertiesId = useId();
  const files = useCodeViewFiles({
    isProjectWorkspace,
    fileScope,
    initialPath,
    fileSelectionRequest,
    copy,
  });
  const {
    workspaceFileEditorRef,
    scopedWorkspaceFileTree,
    fileTreeQuery,
    fileScopePending,
    fileTreeErrorPresentation,
  } = files;
  useImperativeHandle(
    ref,
    () => ({ flush: async () => (await workspaceFileEditorRef.current?.flush()) ?? true }),
    []
  );

  usePublishedRouteBootstrap(routeBootstrapId, codePresentation(files, copy), {
    enabled: publishRouteBootstrap,
  });

  if (fileTreeQuery.isPending || fileScopePending) {
    return <CodeRouteLoadingStateView />;
  }

  if (fileTreeQuery.isError) {
    return <CodeRouteErrorStateView error={fileTreeErrorPresentation!} />;
  }

  if (!hasCodeWorkspaceFiles(scopedWorkspaceFileTree)) {
    return <CodeRouteEmptyStateView />;
  }

  return (
    <CodeViewWorkbench
      files={files}
      copy={copy}
      inlineCopy={inlineCopy}
      applicationLanguage={applicationLanguage}
      isProjectWorkspace={isProjectWorkspace}
      publishRouteBootstrap={publishRouteBootstrap}
      propertiesOpen={propertiesOpen}
      propertiesId={propertiesId}
      inspectedReference={inspectedReference}
      closeReference={closeReference}
      setFileHistoryHost={setFileHistoryHost}
      fileHistoryHost={fileHistoryHost}
      setInspectedReference={setInspectedReference}
      setPropertiesOpen={setPropertiesOpen}
      reconcilePersistedFile={reconcilePersistedFile}
      dbtProject={dbtProject}
      inspectReference={inspectReference}
    />
  );
});

export default CodeView;

function codePresentation(
  {
    scopedWorkspaceFileTree,
    resolvedPath,
    fileTreeQuery,
    fileScopePending,
    fileTreeErrorPresentation,
    fileContentQuery,
    filePreviewErrorPresentation,
  }: ReturnType<typeof useCodeViewFiles>,
  copy: ReturnType<typeof resolveCodeViewCopy>
) {
  return deriveCodeRouteBootstrapPresentation(
    {
      isLoadingFileTree: fileTreeQuery.isPending || fileScopePending,
      fileTreeErrorMessage: fileTreeErrorPresentation?.message ?? null,
      hasWorkspaceFiles: hasCodeWorkspaceFiles(scopedWorkspaceFileTree),
      isLoadingFilePreview: resolvedPath !== undefined && fileContentQuery.isPending,
      filePreviewErrorMessage: filePreviewErrorPresentation?.message ?? null,
    },
    copy
  );
}

function CodeViewWorkbench(
  props: Readonly<{
    files: ReturnType<typeof useCodeViewFiles>;
    copy: ReturnType<typeof resolveCodeViewCopy>;
    inlineCopy: ReturnType<typeof resolveCodeInlineReferenceCopy>;
    applicationLanguage: string;
    isProjectWorkspace: boolean;
    publishRouteBootstrap: boolean;
    propertiesOpen: boolean;
    propertiesId: string;
    inspectedReference: CodeInlineReferenceDetail | undefined;
    closeReference: () => void;
    setFileHistoryHost: (host: HTMLDivElement | null) => void;
    fileHistoryHost: HTMLDivElement | null;
    setInspectedReference: (reference: CodeInlineReferenceDetail | undefined) => void;
    setPropertiesOpen: (value: boolean | ((current: boolean) => boolean)) => void;
    reconcilePersistedFile: CodeViewProps['reconcilePersistedFile'];
    dbtProject: CodeViewProps['dbtProject'];
    inspectReference: (reference: CodeInlineReferenceDetail | undefined) => void;
  }>
) {
  const {
    resolvedPath,
    scopedWorkspaceFileTree,
    requestFileSelection,
    workspaceFileEditorRef,
    fileAuthority,
    graphOwnedPaths,
    persistPendingFileSelection,
  } = props.files;
  const {
    copy,
    isProjectWorkspace,
    publishRouteBootstrap,
    propertiesOpen,
    fileHistoryHost,
    reconcilePersistedFile,
    dbtProject,
    inspectReference,
  } = props;
  return (
    <RouteWorkbenchFrame
      scroll={false}
      bodyClassName="flex"
      bodyContainerClassName="flex"
      presentationMode={publishRouteBootstrap ? 'route' : 'embedded'}
      header={
        !isProjectWorkspace && publishRouteBootstrap ? (
          <div className={routeWorkbenchHeaderBandClassName}>
            <ViewHeader
              className="border-0 bg-transparent px-0 py-0"
              title={copy.title}
              icon={<FileCode2 className="size-6 text-(--status-info)" />}
              subtitle={copy.subtitle}
            />
          </div>
        ) : undefined
      }
      slots={{
        leftPanel: isProjectWorkspace ? undefined : (
          <FileTreePanel
            title={copy.explorerTitle}
            tree={scopedWorkspaceFileTree}
            selectedPath={resolvedPath}
            onSelect={(entry) => {
              if (entry.kind === 'file' && entry.path !== resolvedPath) {
                void requestFileSelection(entry.path);
              }
            }}
          />
        ),
        rightPanel: (isProjectWorkspace ? propertiesOpen : publishRouteBootstrap) ? (
          <CodeViewAuxiliaryPanel {...props} />
        ) : undefined,
        primarySurface: (
          <WorkspaceFileCodeEditor
            approvedPaths={isProjectWorkspace ? props.files.approvedPaths : undefined}
            access={isProjectWorkspace ? 'operation-sql' : 'read-only'}
            fileHistoryHost={fileHistoryHost}
            ref={workspaceFileEditorRef}
            fillAvailableSpace
            headerActions={isProjectWorkspace ? <CodePropertiesToggle {...props} /> : undefined}
            authority={fileAuthority}
            graphOwnedPaths={graphOwnedPaths}
            path={resolvedPath}
            reconcilePersistedFile={reconcilePersistedFile}
            onPersistenceRecovered={persistPendingFileSelection}
            dbtProject={dbtProject}
            onInspectReference={isProjectWorkspace && propertiesOpen ? inspectReference : undefined}
          />
        ),
      }}
    />
  );
}

function CodeViewAuxiliaryPanel(props: Parameters<typeof CodeViewWorkbench>[0]) {
  const { selectedFile, filePropertiesMessage, fileHistoryQuery, resolvedPath } = props.files;
  const {
    isProjectWorkspace,
    propertiesOpen,
    propertiesId,
    copy,
    inspectedReference,
    inlineCopy,
    closeReference,
    applicationLanguage,
    setFileHistoryHost,
    publishRouteBootstrap,
  } = props;
  return isProjectWorkspace ? (
    propertiesOpen ? (
      <section
        id={propertiesId}
        role="region"
        aria-label={copy.filePropertiesTitle}
        className="flex h-full flex-col border-l border-(--border-default)"
      >
        {inspectedReference != null ? (
          <CodeReferenceDetails
            reference={inspectedReference}
            copy={inlineCopy}
            onClose={closeReference}
          />
        ) : (
          <CodeWorkspaceFileProperties
            copy={copy}
            file={selectedFile}
            message={filePropertiesMessage}
            locale={applicationLanguage}
            historyHost={setFileHistoryHost}
          />
        )}
      </section>
    ) : null
  ) : publishRouteBootstrap ? (
    <CodeFileHistoryPanel
      copy={copy}
      selectedPath={resolvedPath}
      entries={fileHistoryQuery.data ?? []}
      isLoading={fileHistoryQuery.isPending}
      error={fileHistoryQuery.error instanceof Error ? fileHistoryQuery.error : null}
    />
  ) : null;
}

function CodePropertiesToggle(props: Parameters<typeof CodeViewWorkbench>[0]) {
  const {
    isProjectWorkspace,
    copy,
    propertiesOpen,
    propertiesId,
    setInspectedReference,
    setPropertiesOpen,
  } = props;
  return isProjectWorkspace ? (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-6"
      aria-label={copy.filePropertiesTitle}
      title={copy.filePropertiesTitle}
      aria-expanded={propertiesOpen}
      aria-controls={propertiesId}
      onClick={() => {
        setInspectedReference(undefined);
        setPropertiesOpen((current) => !current);
      }}
    >
      <PanelRight aria-hidden="true" />
    </Button>
  ) : null;
}
