/**
 * Typed query key registry for TanStack React Query.
 *
 * All query keys used in the application should be defined here so that
 * invalidation, prefetching, and cache management can be reasoned about
 * from a single location.
 */

import { runQueryKeys } from './runQueryKeys';
import type { WorkspaceScope } from '../ports/sessionContext';

type ProjectScope = Pick<WorkspaceScope, 'tenantId' | 'projectId'>;

/** Keep the resource prefix for invalidation, isolate cached reads across sign-ins. */
export function principalQueryKey(key: readonly unknown[], principalId: string | null) {
  return principalId == null ? key : ([...key, { principalId }] as const);
}

const dbtHistoryRoot = (key: string, projectRoot: string) =>
  ['workspace', 'file-history', key, 'dbt', projectRoot] as const;
const bindWorkspaceQueryKeys = (workspaceLayoutKey: string) =>
  ({
    graphDraft: () => ['workspace', 'graph-draft', workspaceLayoutKey] as const,
    graphForView: (viewId: string) => ['workspace', 'graph', workspaceLayoutKey, viewId] as const,
    diffChanges: () => ['workspace', 'diff-changes', workspaceLayoutKey] as const,
    plugins: () => ['workspace', 'plugins', workspaceLayoutKey] as const,
    roles: () => ['workspace', 'roles', workspaceLayoutKey] as const,
    audit: () => ['workspace', 'audit', workspaceLayoutKey] as const,
    fileTree: () => ['workspace', 'file-tree', workspaceLayoutKey] as const,
    fileContentRoot: () => ['workspace', 'file-content', workspaceLayoutKey] as const,
    fileContent: (path: string) => ['workspace', 'file-content', workspaceLayoutKey, path] as const,
    fileHistoryRoot: () => ['workspace', 'file-history', workspaceLayoutKey] as const,
    dbtGitStatus: (configuration: string) =>
      ['workspace', 'dbt-git-status', workspaceLayoutKey, configuration] as const,
    dbtHistoryRoot: (projectRoot: string) => dbtHistoryRoot(workspaceLayoutKey, projectRoot),
    fileHistory: (
      path: string,
      selection: readonly [] | readonly ['pages'] | readonly ['version', string | undefined] = [],
      projectRoot?: string
    ) =>
      projectRoot === undefined
        ? (['workspace', 'file-history', workspaceLayoutKey, path, ...selection] as const)
        : ([...dbtHistoryRoot(workspaceLayoutKey, projectRoot), path, ...selection] as const),
    artifacts: () => ['workspace', 'artifacts', workspaceLayoutKey] as const,
  }) as const;

export const queryKeys = {
  // -------------------------------------------------------------------------
  // Shell
  // -------------------------------------------------------------------------
  shell: {
    platformHealthSnapshot: () => ['shell', 'platform-health', 'snapshot'] as const,
    capabilities: () => ['shell', 'capabilities'] as const,
  },

  projects: {
    githubBinding: (project: ProjectScope) =>
      ['project-github-binding', project.tenantId, project.projectId] as const,
    githubRepositories: (project: ProjectScope, installationId: string) =>
      ['project-github-repositories', project.tenantId, project.projectId, installationId] as const,
  },

  // -------------------------------------------------------------------------
  // Workspace
  // -------------------------------------------------------------------------
  workspace: {
    entities: (scopeKey: string) => ['workspace-entities', scopeKey] as const,
    localHeads: (scopeKey: string) => ['workspace-local-data-heads', scopeKey] as const,
    localPage: (
      scopeKey: string,
      selection: { localDatasetId: string; generationId: string },
      offset: number
    ) =>
      [
        'workspace-local-data-page',
        scopeKey,
        selection.localDatasetId,
        selection.generationId,
        offset,
      ] as const,
    executionTab: ({
      principalId,
      scopeKey,
      executionId,
    }: Readonly<{ principalId: string; scopeKey: string; executionId: string }>) =>
      ['workspace-sql-execution-tab', principalId, scopeKey, executionId] as const,
    worksheetSchemas: (scopeKey: string, connectionId: string | undefined) =>
      ['sql-worksheet-schemas', scopeKey, connectionId] as const,
    worksheetObjects: (
      scopeKey: string,
      connectionId: string | undefined,
      filter: Readonly<{
        schema: Readonly<{ catalog: string; schema: string }> | null;
        query: string;
      }>
    ) =>
      [
        'sql-worksheet-objects',
        scopeKey,
        connectionId,
        filter.schema?.catalog,
        filter.schema?.schema,
        filter.query,
      ] as const,
    warehouseConnections: (
      scope: Pick<WorkspaceScope, 'tenantId' | 'projectId' | 'environmentId'>
    ) =>
      [
        'workspace',
        'warehouse-connections',
        scope.tenantId,
        scope.projectId,
        scope.environmentId,
      ] as const,
    graphDraftRoot: () => ['workspace', 'graph-draft'] as const,
    forLayout: bindWorkspaceQueryKeys,

    dbtProjectGraph: (
      context: DbtProjectQueryContext &
        Readonly<{
          targetAdapter: WorkspaceScope['targetAdapter'] | undefined;
          reader: DbtGraphReader;
        }>
    ) =>
      principalQueryKey(
        [
          'workspace',
          'dbt-project-graph',
          context.tenantId,
          context.projectId,
          context.environmentId,
          context.canvasId,
          context.projectRoot,
          context.revisionToken,
          context.targetAdapter,
          context.reader.principalType,
          context.reader.canBrowseFiles,
        ],
        context.reader.principalId
      ),
    dbtProjectGraphRoot: () => ['workspace', 'dbt-project-graph'] as const,
    dbtSelectedModelAnalysis: (
      context: DbtProjectQueryContext & Readonly<{ selectedUniqueId: string | undefined }>
    ) =>
      [
        'workspace',
        'dbt-selected-model-analysis',
        context.tenantId,
        context.projectId,
        context.environmentId,
        context.canvasId,
        context.projectRoot,
        context.selectedUniqueId,
        context.revisionToken,
      ] as const,

    directory: (
      context: Pick<WorkspaceScope, 'tenantId' | 'projectId' | 'environmentId'> &
        Readonly<{ directory: string }>
    ) =>
      [
        'workspace',
        'file-directory',
        context.tenantId,
        context.projectId,
        context.environmentId,
        context.directory,
      ] as const,
  },

  // -------------------------------------------------------------------------
  // Runs
  // -------------------------------------------------------------------------
  runs: runQueryKeys,

  // -------------------------------------------------------------------------
  // Cost attribution
  // -------------------------------------------------------------------------
  cost: {
    attributionSummary: (
      context: Readonly<{
        tenantId: string;
        projectId: string | null;
        environmentId: string | null;
        limit: number;
      }>
    ) =>
      [
        'cost',
        'attribution-summary',
        context.tenantId,
        context.projectId,
        context.environmentId,
        context.limit,
      ] as const,
  },
} as const;

export type DbtGraphReader = Readonly<{
  principalId: string | null;
  principalType: 'user' | 'service' | null;
  canBrowseFiles: boolean;
}>;

export type DbtProjectQueryContext = Readonly<{
  tenantId: string;
  projectId: string;
  environmentId: string;
  canvasId: string | undefined;
  projectRoot: string | undefined;
  revisionToken?: string;
}>;

export function hasDbtProjectQueryContext(context: DbtProjectQueryContext): boolean {
  return [
    context.tenantId,
    context.projectId,
    context.environmentId,
    context.canvasId,
    context.projectRoot,
  ].every((value) => Boolean(value?.trim()));
}
