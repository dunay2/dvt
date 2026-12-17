/** Owned concern: cache server-projected web UI authorization capabilities.
 * @file apps/web/src/app/stores/authorizationStore.ts
 * @baseline ADR-0056: Web UI authority is server-projected
 * @decision Section 2 - Authorization defaults deny privileged UI actions until server projection loads
 * @consequence The browser cannot grant plan, run, edge-edit, plugin, or RBAC authority optimistically
 * @version 1.0.0
 * @date 2026-05-10
 */
import { create } from 'zustand';

export type UserPermissions = {
  canPlan: boolean;
  canRun: boolean;
  canListRuns?: boolean;
  canViewRun?: boolean;
  canBrowseFiles?: boolean;
  canSaveFiles?: boolean;
  canEditEdges: boolean;
  canPersistGraphDraft: boolean;
  canManagePlugins: boolean;
  canManageRBAC: boolean;
  /** An unprojected legacy snapshot grants neither SQL capability. */
  canExecuteSql?: boolean;
  canViewSqlHistory?: boolean;
  canRebindWarehouseSource?: boolean;
};

type AuthorizationState = {
  userPermissions: UserPermissions;
  principalId: string | null;
  principalType: 'user' | 'service' | null;
  setUserPermissions: (userPermissions: UserPermissions, principalId?: string | null) => void;
};

export const DEFAULT_USER_PERMISSIONS: UserPermissions = {
  canPlan: false,
  canRun: false,
  canListRuns: false,
  canViewRun: false,
  canBrowseFiles: false,
  canSaveFiles: false,
  canEditEdges: false,
  canPersistGraphDraft: false,
  canManagePlugins: false,
  canManageRBAC: false,
  canExecuteSql: false,
  canViewSqlHistory: false,
};

export const useAuthorizationStore = create<AuthorizationState>()((set) => ({
  userPermissions: DEFAULT_USER_PERMISSIONS,
  principalId: null,
  principalType: null,
  setUserPermissions: (userPermissions, principalId) =>
    set(
      principalId === undefined
        ? { userPermissions }
        : { userPermissions, principalId, principalType: null }
    ),
}));
