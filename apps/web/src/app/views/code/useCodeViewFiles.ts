/** Resolve approved project files and coordinate selection with the active editor's save. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FileContent } from '../../ports/workspace';
import type { WorkspaceFileCodeEditorHandle } from './WorkspaceFileCodeEditor';
import type { resolveCodeViewCopy } from './codeViewCopy';
import { useProjectFileTabs } from './ProjectFileTabs';
import {
  useWorkspaceFileContentQuery,
  useWorkspaceFileHistoryQuery,
  useWorkspaceGraphForViewQuery,
  useWorkspaceFileTreeQuery,
} from '../../queries/workspaceQueries';
import {
  hasCodeWorkspaceFilePath,
  deriveCodeGraphFilePaths,
  resolveGraphScopedCodeWorkspaceFileTree,
  resolveInitialCodeFilePath,
  resolveInitialDbtProjectFilePath,
  resolveProjectRootScopedCodeWorkspaceFileTree,
} from './codeViewFileSelection';
import { resolveCodeWorkbenchErrorPresentation } from './codeWorkbenchErrorModel';
const CODE_GRAPH_FILE_SCOPE_VIEW_ID = 'canvas-code-file-scope';

export type CodeViewFileScope =
  | Readonly<{ kind: 'workspace-files' }>
  | Readonly<{
      kind: 'dbt-project-files';
      projectRoot: string;
      initialPath?: string;
    }>;

export function useCodeViewFiles({
  isProjectWorkspace,
  fileScope,
  initialPath,
  fileSelectionRequest,
  copy,
}: Readonly<{
  isProjectWorkspace: boolean;
  fileScope?: CodeViewFileScope;
  initialPath?: string;
  fileSelectionRequest?: Readonly<{ path: string }>;
  copy: ReturnType<typeof resolveCodeViewCopy>;
}>) {
  const isDbtProjectFiles = fileScope?.kind === 'dbt-project-files';
  const preferredPath =
    fileSelectionRequest?.path ??
    (isDbtProjectFiles ? (fileScope.initialPath ?? initialPath) : initialPath);
  const fileTreeQuery = useWorkspaceFileTreeQuery();
  const graphSnapshotQuery = useWorkspaceGraphForViewQuery(
    CODE_GRAPH_FILE_SCOPE_VIEW_ID,
    undefined,
    { enabled: !isDbtProjectFiles }
  );
  const [selectedPath, setSelectedPath] = useState<string | undefined>(() => preferredPath);
  const fileSelectionRequestIdRef = useRef(0);
  const workspaceFileEditorRef = useRef<WorkspaceFileCodeEditorHandle>(null);
  const pendingFileSelectionRef = useRef<Readonly<{
    requestId: number;
    path: string | undefined;
    onSelected?: () => void;
  }> | null>(null);
  const workspaceFileTree = fileTreeQuery.data ?? [];
  const scopedWorkspaceFileTree = useMemo(
    function projectCodeFileTree() {
      return resolveCodeViewFileTree({
        entries: workspaceFileTree,
        fileScope,
        graph: graphSnapshotQuery.data,
      });
    },
    [fileScope, graphSnapshotQuery.data, workspaceFileTree]
  );
  const resolvedPath = useMemo(
    function resolveSelectedCodePath() {
      return resolveCodeViewPath({
        entries: scopedWorkspaceFileTree,
        selectedPath,
        fileScope,
        preferredPath,
      });
    },
    [fileScope, preferredPath, scopedWorkspaceFileTree, selectedPath]
  );
  const fileContentQuery = useWorkspaceFileContentQuery(resolvedPath);
  const graphOwnedPaths = useMemo(
    () => deriveCodeGraphFilePaths(graphSnapshotQuery.data),
    [graphSnapshotQuery.data]
  );
  const graphAuthority = graphSnapshotQuery.data?.authoringAuthority;
  const fileAuthority = resolveCodeFileAuthority(isDbtProjectFiles, graphAuthority);
  const fileHistoryQuery = useWorkspaceFileHistoryQuery(
    isProjectWorkspace ? undefined : resolvedPath
  );
  const selectedFile =
    fileContentQuery.isSuccess && fileContentQuery.data.path === resolvedPath
      ? fileContentQuery.data
      : undefined;
  const fileScopePending =
    !isDbtProjectFiles && fileTreeQuery.isSuccess && graphSnapshotQuery.isPending;
  const fileTreeErrorPresentation = fileTreeQuery.isError
    ? resolveCodeWorkbenchErrorPresentation({
        scope: 'file-tree',
        error: fileTreeQuery.error,
        copy,
      })
    : null;
  const filePreviewErrorPresentation = fileContentQuery.isError
    ? resolveCodeWorkbenchErrorPresentation({
        scope: 'file-preview',
        error: fileContentQuery.error,
        copy,
        selectedPath: resolvedPath,
      })
    : null;
  const filePropertiesMessage = resolveCodeFilePropertiesMessage({
    pending: fileContentQuery.isPending,
    errorTitle: filePreviewErrorPresentation?.title,
    selectedFile,
    copy,
  });
  const persistPendingFileSelection = useCallback(
    async function persistFileSelection(): Promise<void> {
      const pendingSelection = pendingFileSelectionRef.current;
      if (!pendingSelection) {
        return;
      }
      const persisted = (await workspaceFileEditorRef.current?.flush()) ?? true;
      if (persisted && pendingFileSelectionRef.current?.requestId === pendingSelection.requestId) {
        pendingFileSelectionRef.current = null;
        pendingSelection.onSelected?.();
        setSelectedPath(pendingSelection.path);
      }
    },
    []
  );
  const requestFileSelection = useCallback(
    async function selectCodeFile(
      nextPath: string | undefined,
      onSelected?: () => void
    ): Promise<void> {
      if (nextPath !== undefined && !hasCodeWorkspaceFilePath(scopedWorkspaceFileTree, nextPath)) {
        return;
      }
      if (nextPath === selectedPath || nextPath === resolvedPath) {
        fileSelectionRequestIdRef.current += 1;
        pendingFileSelectionRef.current = null;
        return;
      }
      pendingFileSelectionRef.current = {
        requestId: ++fileSelectionRequestIdRef.current,
        path: nextPath,
        onSelected,
      };
      await persistPendingFileSelection();
    },
    [persistPendingFileSelection, resolvedPath, scopedWorkspaceFileTree, selectedPath]
  );
  const approvedPaths = useProjectFileTabs(
    isProjectWorkspace ? resolvedPath : undefined,
    scopedWorkspaceFileTree,
    requestFileSelection
  );
  const latestRequestFileSelectionRef = useRef(requestFileSelection);
  useEffect(() => {
    latestRequestFileSelectionRef.current = requestFileSelection;
  }, [requestFileSelection]);
  useEffect(() => {
    if (!fileTreeQuery.isSuccess) return;
    if (!isDbtProjectFiles && graphSnapshotQuery.isPending) return;
    void latestRequestFileSelectionRef.current(preferredPath);
  }, [
    fileSelectionRequest,
    preferredPath,
    fileTreeQuery.isSuccess,
    isDbtProjectFiles,
    graphSnapshotQuery.isPending,
  ]);

  return {
    approvedPaths,
    selectedFile,
    filePropertiesMessage,
    fileHistoryQuery,
    resolvedPath,
    scopedWorkspaceFileTree,
    requestFileSelection,
    workspaceFileEditorRef,
    fileAuthority,
    graphOwnedPaths,
    persistPendingFileSelection,
    fileTreeQuery,
    fileScopePending,
    fileTreeErrorPresentation,
    fileContentQuery,
    filePreviewErrorPresentation,
  };
}

function resolveCodeFileAuthority(
  isDbtProjectFiles: boolean,
  graphAuthority:
    | NonNullable<ReturnType<typeof useWorkspaceGraphForViewQuery>['data']>['authoringAuthority']
    | undefined
) {
  if (isDbtProjectFiles) return 'dbt-project-files' as const;
  if (graphAuthority?.kind === 'resolved')
    return graphAuthority.binding.authority.kind === 'graph-draft'
      ? ('graph-draft' as const)
      : ('missing' as const);
  if (graphAuthority?.kind === 'unresolved' && graphAuthority.reason === 'mixed_authority')
    return 'mixed' as const;
  return 'missing' as const;
}

function resolveCodeFilePropertiesMessage({
  pending,
  errorTitle,
  selectedFile,
  copy,
}: Readonly<{
  pending: boolean;
  errorTitle: string | undefined;
  selectedFile: FileContent | undefined;
  copy: ReturnType<typeof resolveCodeViewCopy>;
}>) {
  if (pending) return { text: copy.previewLoadingMessage, error: false };
  if (errorTitle !== undefined) return { text: errorTitle, error: true };
  return selectedFile == null ? { text: copy.previewEmptyMessage, error: false } : null;
}

function resolveCodeViewFileTree({
  entries,
  fileScope,
  graph,
}: Readonly<{
  entries: NonNullable<ReturnType<typeof useWorkspaceFileTreeQuery>['data']>;
  fileScope: CodeViewFileScope | undefined;
  graph: Parameters<typeof resolveGraphScopedCodeWorkspaceFileTree>[0]['graph'];
}>) {
  if (fileScope?.kind === 'dbt-project-files')
    return resolveProjectRootScopedCodeWorkspaceFileTree(entries, fileScope.projectRoot);
  if (fileScope?.kind === 'workspace-files') return entries;
  return resolveGraphScopedCodeWorkspaceFileTree({ entries, graph });
}

function resolveCodeViewPath({
  entries,
  selectedPath,
  fileScope,
  preferredPath,
}: Readonly<{
  entries: Parameters<typeof hasCodeWorkspaceFilePath>[0];
  selectedPath: string | undefined;
  fileScope: CodeViewFileScope | undefined;
  preferredPath: string | undefined;
}>) {
  if (hasCodeWorkspaceFilePath(entries, selectedPath)) return selectedPath;
  if (fileScope?.kind === 'dbt-project-files')
    return resolveInitialDbtProjectFilePath(entries, {
      projectRoot: fileScope.projectRoot,
      preferredPath,
    });
  return resolveInitialCodeFilePath(entries);
}
