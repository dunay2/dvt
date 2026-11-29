/** Project identity, granted environments and browser-only navigation history. */
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import { sameWorkspaceScopeIdentity } from '../../services/session/workspaceScopeSelectionPort';
import type { ProjectDescriptor } from '../../services/projectOnboarding/projectOnboardingService';

type ProjectIdentity = Pick<WorkspaceScopeIdentity, 'tenantId' | 'projectId'>;
const RECENT_PROJECTS_KEY = 'dvt-web-recent-projects';
const RECENT_LIMIT = 12;

export function projectIdentityKey({ tenantId, projectId }: ProjectIdentity): string {
  return JSON.stringify([tenantId, projectId]);
}

export function projectEnvironments(
  project: ProjectDescriptor,
  grants: readonly WorkspaceScopeIdentity[]
): WorkspaceScopeIdentity[] {
  return grants.filter(
    (grant) =>
      grant.tenantId === project.tenantId &&
      grant.projectId === project.projectId &&
      project.environmentIds.includes(grant.environmentId)
  );
}

export function inspectedEnvironment(
  environments: readonly WorkspaceScopeIdentity[],
  active: WorkspaceScopeIdentity,
  environmentId?: string
) {
  const activeGrant = environments.find((scope) => sameWorkspaceScopeIdentity(scope, active));
  const environment =
    environments.find((scope) => scope.environmentId === environmentId) ??
    activeGrant ??
    environments[0];
  const isActive = environment != null && sameWorkspaceScopeIdentity(environment, active);
  return { activeGrant, environment, isActive };
}

export function filterManagedProjects({
  projects,
  query,
  recent,
}: Readonly<{
  projects: readonly ProjectDescriptor[];
  query: string;
  recent?: readonly string[];
}>): ProjectDescriptor[] {
  const search = query.trim().toLocaleLowerCase();
  const matches = projects.filter((project) =>
    [project.name, project.tenantId, project.projectId].some((term) =>
      term.toLocaleLowerCase().includes(search)
    )
  );
  if (recent == null) return matches;
  const byIdentity = new Map(matches.map((project) => [projectIdentityKey(project), project]));
  return recent.flatMap((key) => {
    const project = byIdentity.get(key);
    return project == null ? [] : [project];
  });
}

export function readRecentProjects(): string[] {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(RECENT_PROJECTS_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return [...new Set(raw.filter((value): value is string => typeof value === 'string'))].slice(
      0,
      RECENT_LIMIT
    );
  } catch {
    return [];
  }
}

export function rememberOpenedProject(
  project: ProjectIdentity,
  recent: readonly string[]
): string[] {
  const key = projectIdentityKey(project);
  const updated = [key, ...recent.filter((entry) => entry !== key)].slice(0, RECENT_LIMIT);
  try {
    sessionStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify(updated));
  } catch {
    // Storage availability is independent of a successful workspace selection.
  }
  return updated;
}
