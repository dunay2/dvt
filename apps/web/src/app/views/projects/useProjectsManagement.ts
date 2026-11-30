/** Maintain Projects screen state and delegate protected project and scope operations. */
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  WORKSPACE_SCOPE_SELECTION_STATUS,
  type WorkspaceScopeIdentity,
} from '../../ports/workspaceScopeSelection';
import { useWorkspaceScopeSelection } from '../../services/AppServicesContext';
import { activateProjectWorkspace } from '../../services/projectOnboarding/activateProjectWorkspace';
import {
  createProjectOnboardingService,
  type ProjectDescriptor,
  type ProjectOnboardingService,
} from '../../services/projectOnboarding/projectOnboardingService';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { ProjectAdmissionCallbacks } from '../projectAdmission/useProjectAdmissionController';
import { resolveProjectManagementCopy } from './projectManagementCopy';
import {
  filterManagedProjects,
  projectIdentityKey,
  readRecentProjects,
  rememberOpenedProject,
} from './projectManagementModel';
import { useProjectManagementNavigation } from './projectManagementNavigation';
import { useManagedProjectCatalog } from './useManagedProjectCatalog';

function useProjectCreation(
  service: ProjectOnboardingService,
  catalog: ReturnType<typeof useManagedProjectCatalog>,
  scopePort: ReturnType<typeof useWorkspaceScopeSelection>,
  onCreated: (project: ProjectDescriptor) => void
) {
  const [request, setRequest] = useState<{ tenantId?: string } | null>(null);
  const fixedTenantId = request?.tenantId;
  const creationService = useMemo(() => {
    if (fixedTenantId || catalog.status !== 'ready') return service;
    return { ...service, listProjects: async () => catalog.data };
  }, [catalog, fixedTenantId, service]);

  const activateCreatedProject: ProjectAdmissionCallbacks['onProjectCreated'] = async (
    { defaultWorkspace, project },
    signal
  ) => {
    const publication = await activateProjectWorkspace(defaultWorkspace, {
      workspaceScopeSelection: scopePort,
      signal,
    });
    publication.assertCurrent();
    if (!signal.aborted) onCreated(project);
  };

  return {
    start: (tenantId?: string) => setRequest(tenantId ? { tenantId } : {}),
    dialog: {
      open: request !== null,
      ...(fixedTenantId === undefined ? {} : { fixedTenantId }),
      onOpenChange: (open: boolean) => {
        if (!open) setRequest(null);
      },
      service: creationService,
      activateCreatedProject,
    },
  };
}

export function useProjectsManagement() {
  const service = useMemo(
    () => createProjectOnboardingService(undefined, { includeMetadata: true }),
    []
  );
  const scopePort = useWorkspaceScopeSelection();
  const selection = useSyncExternalStore(
    scopePort.subscribeSelection,
    scopePort.getSelection,
    scopePort.getSelection
  );
  const copy = resolveProjectManagementCopy(useApplicationLanguageStore((state) => state.language));
  const [version, setVersion] = useState(0);
  const catalog = useManagedProjectCatalog(service, version);
  const navigation = useProjectManagementNavigation();
  const { selectedKey } = navigation;
  const [query, setQuery] = useState('');
  const [recentOnly, setRecentOnly] = useState(false);
  const [recent, setRecent] = useState(readRecentProjects);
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
    (selectedKey && !query && !recentOnly ? undefined : visible[0]);

  const creation = useProjectCreation(service, catalog, scopePort, (project) => {
    setRecent(rememberOpenedProject(project, recent));
    navigation.selectProject(project, 'general');
    setRecentOnly(false);
    setQuery('');
    reload();
  });

  function reload(): void {
    setVersion((value) => value + 1);
  }

  function open(scope: WorkspaceScopeIdentity): boolean {
    const result = scopePort.selectWorkspaceScope(scope);
    if (result.status !== WORKSPACE_SCOPE_SELECTION_STATUS.selected) return false;
    setRecent(rememberOpenedProject(result.selectedScope, recent));
    return true;
  }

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
    navigation,
    inspect: navigation.selectProject,
    open,
    creation,
  };
}
