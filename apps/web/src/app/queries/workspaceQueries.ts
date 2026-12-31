/** Owned concern: bind workspace query hooks to their minimal service ports. */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import {
  useWorkspaceAdminReadPort,
  useWorkspaceDiffQueryPort,
  useWorkspaceFileHistoryQueryPort,
  useWorkspaceFilesQueryPort,
  useWorkspaceGraphSnapshotQueryPort,
  useWorkspacePluginCatalogQueryPort,
  useSessionContext,
} from '../services/AppServicesContext';
import type {
  FileContent,
  IWorkspaceFileHistoryQueryPort,
  WorkspaceFileEntry,
  WorkspaceFileHistoryEntry,
} from '../ports/workspace';
import type { WorkspaceScope } from '../ports/sessionContext';
import { classifyWorkspaceArtifact, type WorkspaceArtifactKind } from './workspaceArtifactPolicy';
import { useAuthorizationStore } from '../stores/authorizationStore';
import { principalQueryKey, queryKeys } from './queryKeys';

export type WorkspaceArtifactRecord = {
  file: FileContent;
  parsedContent: unknown;
  key: string;
  label: string;
  language: string;
  kind: WorkspaceArtifactKind;
};

export type WorkspaceArtifactMap = Record<string, WorkspaceArtifactRecord>;

export function useWorkspaceQueryContext(): Readonly<{ scope: WorkspaceScope; layoutKey: string }> {
  const sessionContext = useSessionContext();
  const scope = useSyncExternalStore(
    sessionContext.subscribeWorkspaceScope,
    sessionContext.getWorkspaceScopeSnapshot,
    sessionContext.getWorkspaceScopeSnapshot
  );
  return { scope, layoutKey: `${scope.tenantId}::${scope.projectId}::${scope.environmentId}` };
}

function useWorkspaceLayoutKey(): string {
  return useWorkspaceQueryContext().layoutKey;
}

function flattenWorkspaceEntries(entries: WorkspaceFileEntry[]): WorkspaceFileEntry[] {
  return entries.flatMap((entry) => [
    entry,
    ...(entry.children ? flattenWorkspaceEntries(entry.children) : []),
  ]);
}

function parseStructuredContent(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    return content;
  }
}

async function loadWorkspaceArtifacts(
  listFiles: () => Promise<WorkspaceFileEntry[]>,
  getFileContent: (path: string) => Promise<FileContent>
): Promise<WorkspaceArtifactMap> {
  const entries = flattenWorkspaceEntries(await listFiles());
  const classifiedEntries = entries.flatMap((entry) => {
    const classification = classifyWorkspaceArtifact(entry);
    return classification ? [{ entry, classification }] : [];
  });
  const records = await Promise.all(
    classifiedEntries.map(async ({ entry, classification }) => {
      const file = await getFileContent(entry.path);
      const parsedContent =
        classification.language === 'json' ? parseStructuredContent(file.content) : file.content;
      return [
        classification.key,
        {
          file,
          parsedContent,
          key: classification.key,
          label: classification.label,
          language: classification.language,
          kind: classification.kind,
        },
      ] as const;
    })
  );

  return Object.fromEntries(records);
}

export function useWorkspaceDiffChangesQuery() {
  const workspaceDiffQuery = useWorkspaceDiffQueryPort();
  const workspaceLayoutKey = useWorkspaceLayoutKey();
  return useQuery({
    queryKey: queryKeys.workspace.forLayout(workspaceLayoutKey).diffChanges(),
    queryFn: () => workspaceDiffQuery.getDiffChanges(),
  });
}

export function useWorkspacePluginCatalogQuery() {
  const workspacePluginCatalogQuery = useWorkspacePluginCatalogQueryPort();
  const workspaceLayoutKey = useWorkspaceLayoutKey();
  return useQuery({
    queryKey: queryKeys.workspace.forLayout(workspaceLayoutKey).plugins(),
    queryFn: () => workspacePluginCatalogQuery.getPlugins(),
  });
}

export function useWorkspaceGraphForViewQuery(
  viewId: string,
  staleTime?: number,
  options: Readonly<{ enabled?: boolean }> = {}
) {
  const workspaceGraphSnapshotQuery = useWorkspaceGraphSnapshotQueryPort();
  const workspaceLayoutKey = useWorkspaceLayoutKey();
  return useQuery({
    queryKey: queryKeys.workspace.forLayout(workspaceLayoutKey).graphForView(viewId),
    queryFn: () => workspaceGraphSnapshotQuery.getGraphSnapshot(),
    enabled: options.enabled ?? true,
    ...(typeof staleTime === 'number' ? { staleTime } : {}),
  });
}

export function useFileTreeKey(workspaceLayoutKey: string) {
  const principalId = useAuthorizationStore((state) => state.principalId);
  return principalQueryKey(
    queryKeys.workspace.forLayout(workspaceLayoutKey).fileTree(),
    principalId
  );
}

export function useWorkspaceFileTreeQuery(options: Readonly<{ enabled?: boolean }> = {}) {
  const workspaceFilesQuery = useWorkspaceFilesQueryPort();
  const workspaceLayoutKey = useWorkspaceLayoutKey();
  return useQuery({
    queryKey: useFileTreeKey(workspaceLayoutKey),
    queryFn: () => workspaceFilesQuery.listFiles(),
    enabled: options.enabled ?? true,
  });
}

export function useWorkspaceFileContentQuery(path: string | undefined) {
  const workspaceFilesQuery = useWorkspaceFilesQueryPort();
  const workspaceLayoutKey = useWorkspaceLayoutKey();
  return useQuery({
    enabled: path != null,
    queryKey: queryKeys.workspace.forLayout(workspaceLayoutKey).fileContent(path ?? ''),
    queryFn: () => workspaceFilesQuery.getFileContent(path ?? ''),
  });
}

function useFileHistoryPagesOptions(
  query: Pick<IWorkspaceFileHistoryQueryPort, 'getFileHistory'>,
  path: string | undefined,
  { scope, layoutKey }: ReturnType<typeof useWorkspaceQueryContext>,
  dbtProjectRoot?: string
) {
  const principalId = useAuthorizationStore((state) => state.principalId);
  return {
    queryKey: principalQueryKey(
      queryKeys.workspace.forLayout(layoutKey).fileHistory(path ?? '', ['pages'], dbtProjectRoot),
      principalId
    ),
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      query.getFileHistory(path ?? '', pageParam ?? undefined, versionScope(scope, dbtProjectRoot)),
    initialPageParam: null as string | null,
    getNextPageParam: (page: WorkspaceFileHistoryEntry[]) =>
      page.length === 20 ? page.at(-1)?.commitSha : undefined,
    enabled: path != null,
    staleTime: 30_000,
  };
}

export function useWorkspaceFileHistoryQuery(path: string | undefined) {
  const query = useWorkspaceFileHistoryQueryPort();
  const context = useWorkspaceQueryContext();
  return useInfiniteQuery({
    ...useFileHistoryPagesOptions(query, path, context),
    select: ({ pages }) => pages[0],
  });
}

function versionScope(scope: WorkspaceScope, dbtProjectRoot: string | undefined) {
  return dbtProjectRoot === undefined ? scope : { ...scope, dbtProjectRoot };
}

export function useWorkspaceFileVersionQueries(
  path: string,
  revision: string | undefined,
  dbtProjectRoot?: string
) {
  const query = useWorkspaceFileHistoryQueryPort();
  const context = useWorkspaceQueryContext();
  const { layoutKey } = context;
  const scope = versionScope(context.scope, dbtProjectRoot);
  const history = useFileHistoryPagesOptions(query, path, context, dbtProjectRoot);
  const pages = useInfiniteQuery(history);
  const principalId = useAuthorizationStore((state) => state.principalId);
  const version = useQuery({
    enabled: revision !== undefined,
    queryKey: principalQueryKey(
      queryKeys.workspace
        .forLayout(layoutKey)
        .fileHistory(path, ['version', revision], dbtProjectRoot),
      principalId
    ),
    queryFn: async () => {
      const result = await query.getFileVersionContent(path, revision!, scope);
      if (result.path !== path || result.commitSha !== revision)
        throw new Error('Unconfirmed file version');
      return result;
    },
  });
  return { pages, version, historyKey: history.queryKey, scope };
}

export function useWorkspaceRolesQuery() {
  const workspaceAdminRead = useWorkspaceAdminReadPort();
  const workspaceLayoutKey = useWorkspaceLayoutKey();
  return useQuery({
    queryKey: queryKeys.workspace.forLayout(workspaceLayoutKey).roles(),
    queryFn: () => workspaceAdminRead.getRoles(),
  });
}

export function useWorkspaceAuditQuery() {
  const workspaceAdminRead = useWorkspaceAdminReadPort();
  const workspaceLayoutKey = useWorkspaceLayoutKey();
  return useQuery({
    queryKey: queryKeys.workspace.forLayout(workspaceLayoutKey).audit(),
    queryFn: () => workspaceAdminRead.getAuditLog(),
  });
}

export function useWorkspaceArtifactsQuery() {
  const workspaceFilesQuery = useWorkspaceFilesQueryPort();
  const workspaceLayoutKey = useWorkspaceLayoutKey();
  return useQuery<WorkspaceArtifactMap>({
    queryKey: queryKeys.workspace.forLayout(workspaceLayoutKey).artifacts(),
    queryFn: () =>
      loadWorkspaceArtifacts(workspaceFilesQuery.listFiles, workspaceFilesQuery.getFileContent),
  });
}
