/** Owned concern: resolve session, granted workspaces, and validated browser selection. */
import { WorkspaceContextResponseSchema, asNonBlankString } from '@dvt/contracts';
import type { ProjectWorkspaceDescriptor, WorkspaceContextResponse } from '@dvt/contracts';

import type { ApiClient } from '../api/createApiClient';
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import { useAuthorizationStore, type UserPermissions } from '../../stores/authorizationStore';
import { useSessionStore } from '../../stores/sessionStore';
import {
  beginSessionContextPublication,
  type SessionContextPublication,
} from './sessionContextPublication';
import {
  WorkspaceScopeSelectionError,
  resolveSelectedWorkspaceScope,
  sameWorkspaceScopeIdentity,
} from './workspaceScopeSelectionPort';

type SessionResponse = {
  readonly principal?: {
    readonly principalId?: string;
    readonly principalType?: 'user' | 'service';
  };
  readonly permissions?: Partial<UserPermissions>;
  readonly grants?: {
    readonly scopes?: readonly string[];
  };
};

export function interruptedWorkspace() {
  const state = useSessionStore.getState();
  return state.workspaceScopeSelectionRejectionReason === 'workspace_scope_unresolved'
    ? state.rejectedWorkspaceScope
    : undefined;
}

export function rememberInterruptedWorkspace(scope?: WorkspaceScopeIdentity) {
  const state = useSessionStore.getState();
  if (!scope && state.availableWorkspaces.length === 0) return;
  state.recordRejectedWorkspaceScopeSelection(
    scope ?? {
      tenantId: state.tenantId,
      projectId: state.projectId,
      environmentId: state.environmentId,
    },
    'workspace_scope_unresolved'
  );
}

function resolveRouteWorkspaceContext(
  currentContext: WorkspaceScopeIdentity,
  workspaceContext: WorkspaceContextResponse
): ProjectWorkspaceDescriptor {
  return (
    workspaceContext.availableWorkspaces.find((workspace) =>
      sameWorkspaceScopeIdentity(workspace, currentContext)
    ) ?? workspaceContext.defaultWorkspace
  );
}

function readServerPermission(
  permissions: Partial<UserPermissions> | undefined,
  key: keyof UserPermissions
): boolean | undefined {
  const value = permissions?.[key];
  return typeof value === 'boolean' ? value : undefined;
}

function hasAnyScope(scopes: ReadonlySet<string>, expectedScopes: readonly string[]): boolean {
  return expectedScopes.some((scope) => scopes.has(scope));
}

function projectPermissionsFromSession(session: SessionResponse): UserPermissions {
  const scopes = new Set(session.grants?.scopes ?? []);

  return {
    canPlan:
      readServerPermission(session.permissions, 'canPlan') ??
      hasAnyScope(scopes, ['run:start', 'plan:preview', 'plan:compile']),
    canRun:
      readServerPermission(session.permissions, 'canRun') ?? hasAnyScope(scopes, ['run:start']),
    canEditEdges:
      readServerPermission(session.permissions, 'canEditEdges') ??
      hasAnyScope(scopes, ['workspace:graph-draft:save']),
    canPersistGraphDraft:
      readServerPermission(session.permissions, 'canPersistGraphDraft') ??
      hasAnyScope(scopes, ['workspace:graph-draft:save']),
    canManagePlugins:
      readServerPermission(session.permissions, 'canManagePlugins') ??
      hasAnyScope(scopes, ['plugin:manage', 'plugins:manage']),
    canManageRBAC:
      readServerPermission(session.permissions, 'canManageRBAC') ??
      hasAnyScope(scopes, ['rbac:manage', 'admin:rbac:manage']),
    canListRuns: scopes.has('run:list'),
    canViewRun: scopes.has('run:view'),
    canBrowseFiles: scopes.has('workspace:files:view'),
    canSaveFiles: scopes.has('workspace:files:save'),
    canRebindWarehouseSource: hasAnyScope(scopes, ['workspace:source-import:rebind']),
    canExecuteSql: hasAnyScope(scopes, ['workspace:sql:execute']),
    canViewSqlHistory: hasAnyScope(scopes, ['workspace:sql-history:view']),
  };
}

export async function resolveProtectedRouteSessionContext(
  apiClient: Pick<ApiClient, 'getJson'>,
  options: Readonly<{
    signal?: AbortSignal;
    ready?: Promise<void>;
    requestedScope?: WorkspaceScopeIdentity;
  }> = {}
): Promise<SessionContextPublication> {
  const publication = beginSessionContextPublication(options.signal);
  try {
    const requestInit = { signal: options.signal, includeSessionHeaders: false };
    const session = await apiClient.getJson<SessionResponse>('/session', requestInit);
    publication.assertCurrent();

    const workspaceContext = WorkspaceContextResponseSchema.parse(
      await apiClient.getJson<unknown>('/workspace/context', requestInit)
    );
    publication.assertCurrent();

    // Keep a pending navigation from projecting the new scope into the outgoing view.
    if (options.ready) {
      await options.ready;
      publication.assertCurrent();
    }
    const currentScope = useSessionStore.getState();
    const recovery = options.requestedScope ?? interruptedWorkspace();
    const selection = recovery ?? currentScope.workspaceScopePreference ?? currentScope;
    const selectedWorkspaceContext = resolveRouteWorkspaceContext(selection, workspaceContext);
    if (recovery && !sameWorkspaceScopeIdentity(selection, selectedWorkspaceContext)) {
      throw new WorkspaceScopeSelectionError(
        'workspace_scope_unavailable',
        selection,
        selectedWorkspaceContext
      );
    }
    const resolvedWorkspaceContext = resolveSelectedWorkspaceScope({
      currentScope: selectedWorkspaceContext,
      defaultWorkspace: workspaceContext.defaultWorkspace,
      availableWorkspaces: workspaceContext.availableWorkspaces,
    });

    // Admit the complete snapshot once. There is no asynchronous boundary between
    // the two projections; a synchronous subscriber may start the next query,
    // but must not leave this already-admitted publication half written.
    publication.assertCurrent();
    const principal = session.principal;
    useAuthorizationStore.setState({
      userPermissions: projectPermissionsFromSession(session),
      principalId:
        typeof principal?.principalId === 'string' ? principal.principalId.trim() || null : null,
      principalType: principal?.principalType ?? null,
    });
    useSessionStore.getState().setWorkspaceScopeSelectionContext({
      selectedScope: {
        tenantId: asNonBlankString(resolvedWorkspaceContext.selectedScope.tenantId),
        projectId: asNonBlankString(resolvedWorkspaceContext.selectedScope.projectId),
        projectName: resolvedWorkspaceContext.selectedScope.projectName,
        environmentId: asNonBlankString(resolvedWorkspaceContext.selectedScope.environmentId),
      },
      targetAdapter: workspaceContext.deploymentScope.targetAdapter,
      availableTargetAdapters: workspaceContext.deploymentScope.availableTargetAdapters,
      availableWorkspaces: resolvedWorkspaceContext.availableWorkspaces.map((workspace) => ({
        tenantId: asNonBlankString(workspace.tenantId),
        projectId: asNonBlankString(workspace.projectId),
        projectName: workspace.projectName,
        environmentId: asNonBlankString(workspace.environmentId),
      })),
    });
    publication.assertCurrent();
    return publication;
  } catch (error) {
    // A transport may ignore abort or normalize it as a network failure.
    // Obsolete errors cannot drive the current route's recovery either.
    publication.assertCurrent();
    rememberInterruptedWorkspace();
    throw error;
  }
}
