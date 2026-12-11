/** URL selection is a view of the authorized catalog; activation remains explicit. */
import { useSearchParams } from 'react-router';
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import { projectIdentityKey } from './projectManagementModel';

export const projectSections = [
  'general',
  'documentation',
  'environments',
  'configuration',
  'repository',
  'connections',
  'tenant',
] as const;
export type ProjectSection = (typeof projectSections)[number];
type Identity = Pick<WorkspaceScopeIdentity, 'tenantId' | 'projectId'>;

export function projectManagementLocation(project: Identity, section: ProjectSection = 'general') {
  const search = new URLSearchParams({ tenant: project.tenantId, project: project.projectId });
  if (section !== 'general') search.set('section', section);
  return { pathname: '/projects', search: search.toString() };
}

export function useProjectManagementNavigation() {
  const [params, navigate] = useSearchParams();
  const tenantId = params.get('tenant');
  const projectId = params.get('project');
  const hasProject = params.has('project') || params.has('tenant');
  const section = projectSections.find((id) => id === params.get('section')) ?? 'general';

  function selectProject(project: Identity, nextSection: ProjectSection = section): void {
    const next = new URLSearchParams(params);
    next.set('tenant', project.tenantId);
    next.set('project', project.projectId);
    if (nextSection === 'general') next.delete('section');
    else next.set('section', nextSection);
    if (next.toString() !== params.toString()) navigate(next);
  }
  return {
    selectedKey: hasProject
      ? projectIdentityKey({ tenantId: tenantId ?? '', projectId: projectId ?? '' })
      : undefined,
    section,
    selectProject,
    changeSection: (project: Identity, value: string) => {
      const next = projectSections.find((id) => id === value);
      if (next) selectProject(project, next);
    },
  };
}
