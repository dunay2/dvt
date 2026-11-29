/** Maintain Projects screen state and delegate protected project and scope operations. */
import { useMemo, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import {
  WORKSPACE_SCOPE_SELECTION_STATUS,
  type WorkspaceScopeIdentity,
} from '../../ports/workspaceScopeSelection';
import { useWorkspaceScopeSelection } from '../../services/AppServicesContext';
import { activateProjectWorkspace } from '../../services/projectOnboarding/activateProjectWorkspace';
import { createProjectOnboardingService } from '../../services/projectOnboarding/projectOnboardingService';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { ProjectAdmissionCallbacks } from '../projectAdmission/useProjectAdmissionController';
import { resolveProjectManagementCopy } from './projectManagementCopy';
import {
  filterManagedProjects,
  projectIdentityKey,
  readRecentProjects,
  rememberOpenedProject,
} from './projectManagementModel';
import { useManagedProjectCatalog } from './useManagedProjectCatalog';

export function useProjectsManagement() {
  const service = useMemo(() => createProjectOnboardingService(), []);
  const scopePort = useWorkspaceScopeSelection();
  const selection = useSyncExternalStore(
    scopePort.subscribeSelection,
    scopePort.getSelection,
    scopePort.getSelection
  );
  const navigate = useNavigate();
  const copy = resolveProjectManagementCopy(useApplicationLanguageStore((state) => state.language));
  const [version, setVersion] = useState(0);
  const catalog = useManagedProjectCatalog(service, version);
  const [selectedKey, setSelectedKey] = useState<string>();
  const [query, setQuery] = useState('');
  const [recentOnly, setRecentOnly] = useState(false);
  const [recent, setRecent] = useState(readRecentProjects);
  const [creating, setCreating] = useState(false);
  const projects = catalog.status === 'ready' ? catalog.data.projects : [];
  const activeKey = projectIdentityKey(selection.selectedScope);
  const activeName = projects.find((project) => projectIdentityKey(project) === activeKey)?.name;
  const visible = filterManagedProjects({
    projects,
    query,
    recent: recentOnly ? recent : undefined,
  });
  const inspected =
    visible.find((project) => projectIdentityKey(project) === (selectedKey ?? activeKey)) ??
    visible[0];

  // The existing creation dialog can consume the list already loaded by this route.
  const creationService = useMemo(() => {
    if (catalog.status !== 'ready') return service;
    return { ...service, listProjects: async () => catalog.data };
  }, [catalog, service]);

  function reload(): void {
    setVersion((value) => value + 1);
  }

  function open(scope: WorkspaceScopeIdentity): boolean {
    const result = scopePort.selectWorkspaceScope(scope);
    if (result.status !== WORKSPACE_SCOPE_SELECTION_STATUS.selected) return false;
    setRecent(rememberOpenedProject(result.selectedScope, recent));
    void navigate('/canvas');
    return true;
  }

  const created: ProjectAdmissionCallbacks['onProjectCreated'] = async (
    { defaultWorkspace, project },
    signal
  ) => {
    const publication = await activateProjectWorkspace(defaultWorkspace, {
      workspaceScopeSelection: scopePort,
      signal,
    });
    publication.assertCurrent();
    if (signal.aborted) return;
    setRecent(rememberOpenedProject(project, recent));
    setSelectedKey(projectIdentityKey(project));
    setRecentOnly(false);
    setQuery('');
    reload();
  };

  return {
    copy,
    selection,
    catalog,
    reload,
    activeKey,
    activeName,
    visible,
    inspected,
    filters: { query, onQuery: setQuery, recentOnly, onFilter: setRecentOnly },
    inspect: setSelectedKey,
    open,
    creation: {
      open: creating,
      onOpenChange: setCreating,
      service: creationService,
      activateCreatedProject: created,
    },
  };
}
