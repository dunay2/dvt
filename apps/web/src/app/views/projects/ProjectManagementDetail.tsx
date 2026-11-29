/** Inspect a catalog row and request an explicit environment activation. */
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import type {
  ProjectDescriptor,
  ProjectOnboardingCatalog,
} from '../../services/projectOnboarding/projectOnboardingService';
import { sameWorkspaceScopeIdentity } from '../../services/session/workspaceScopeSelectionPort';
import { ProjectEnvironmentResources } from './ProjectEnvironmentResources';
import { ProjectGitHubBinding } from './ProjectGitHubBinding';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

import { projectSections, type ProjectSection } from './projectManagementNavigation';
import { ProjectTenantAccess } from './ProjectTenantAccess';
import { ProjectDescription } from './ProjectDescription';

function ProjectGeneral({
  project,
  copy,
  onSaved,
}: Readonly<{
  project: ProjectDescriptor;
  copy: ProjectManagementCopy;
  onSaved: () => void;
}>): JSX.Element {
  return (
    <>
      <ProjectDescription project={project} copy={copy} onSaved={onSaved} />
      <dl className={styles.metadata}>
        <div>
          <dt>{copy.organization}</dt>
          <dd>{project.tenantId}</dd>
        </div>
        <div>
          <dt>{copy.identifier}</dt>
          <dd>{project.projectId}</dd>
        </div>
      </dl>
    </>
  );
}

function GrantedEnvironments({
  environments,
  active,
  copy,
  onActivate,
}: Readonly<{
  environments: readonly WorkspaceScopeIdentity[];
  active: WorkspaceScopeIdentity;
  copy: ProjectManagementCopy;
  onActivate: (scope: WorkspaceScopeIdentity) => void;
}>): JSX.Element {
  if (environments.length === 0) return <p>{copy.noEnvironments}</p>;
  return (
    <ul className={styles.environmentList}>
      {environments.map((scope) => (
        <li key={scope.environmentId}>
          {scope.environmentId}
          {sameWorkspaceScopeIdentity(scope, active) ? (
            <span className={styles.active}>{copy.active}</span>
          ) : (
            <Button size="sm" variant="outline" onClick={() => onActivate(scope)}>
              {copy.open}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function inspectedEnvironment(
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

type EnvironmentHeaderProps = ReturnType<typeof inspectedEnvironment> &
  Readonly<{
    environments: readonly WorkspaceScopeIdentity[];
    name: string;
    copy: ProjectManagementCopy;
    onInspect: (id: string) => void;
    onActivate: (scope: WorkspaceScopeIdentity) => void;
  }>;

function EnvironmentHeader({
  environments,
  name,
  copy,
  activeGrant,
  environment,
  isActive,
  onInspect,
  onActivate,
}: EnvironmentHeaderProps): JSX.Element {
  return (
    <div className={styles.detailHeader}>
      <div>
        <h2 id="selected-project">{name}</h2>
        {activeGrant && (
          <p className={styles.active}>
            {copy.active} · {activeGrant.environmentId}
          </p>
        )}
      </div>
      <div className={styles.openControls}>
        <label>
          <span>{copy.environment}</span>
          <select
            disabled={environments.length === 0}
            value={environment?.environmentId ?? ''}
            onChange={(event) => {
              onInspect(event.target.value);
            }}
          >
            {environments.map((scope) => (
              <option key={scope.environmentId} value={scope.environmentId}>
                {scope.environmentId}
              </option>
            ))}
          </select>
        </label>
        {!isActive && (
          <Button
            size="sm"
            disabled={environment == null}
            onClick={() => {
              if (environment) onActivate(environment);
            }}
          >
            {copy.open}
          </Button>
        )}
      </div>
    </div>
  );
}

type DetailProps = Readonly<{
  project: ProjectDescriptor;
  catalog: ProjectOnboardingCatalog;
  section: ProjectSection;
  onSectionChange: (project: ProjectDescriptor, section: string) => void;
  onProfileSaved: () => void;
  onCreateTenantProject: (tenantId: string, trigger: HTMLButtonElement) => void;
  environments: readonly WorkspaceScopeIdentity[];
  active: WorkspaceScopeIdentity;
  copy: ProjectManagementCopy;
  onOpen: (scope: WorkspaceScopeIdentity) => boolean;
}>;

function ProjectSectionContent({
  detail,
  inspection,
  activate,
}: Readonly<{
  detail: DetailProps;
  inspection: ReturnType<typeof inspectedEnvironment>;
  activate: (scope: WorkspaceScopeIdentity) => void;
}>): JSX.Element {
  const { section, project, copy } = detail;
  if (section === 'tenant')
    return (
      <ProjectTenantAccess
        tenantId={project.tenantId}
        catalog={detail.catalog}
        onCreateTenantProject={detail.onCreateTenantProject}
      />
    );
  if (section === 'environments')
    return (
      <GrantedEnvironments
        environments={detail.environments}
        active={detail.active}
        copy={copy}
        onActivate={activate}
      />
    );
  return (
    <>
      {section === 'general' && (
        <ProjectGeneral project={project} copy={copy} onSaved={detail.onProfileSaved} />
      )}
      {section === 'repository' && <ProjectGitHubBinding project={project} copy={copy} />}
      <ProjectEnvironmentResources
        key={inspection.environment?.environmentId}
        section={section}
        copy={copy}
        active={inspection.isActive}
      />
    </>
  );
}

export function ProjectManagementDetail(detail: DetailProps): JSX.Element {
  const { project, section, onSectionChange, environments, active, copy, onOpen } = detail;
  const [environmentId, setEnvironmentId] = useState<string | undefined>();
  const [rejected, setRejected] = useState(false);
  const inspection = inspectedEnvironment(environments, active, environmentId);

  function activate(scope: WorkspaceScopeIdentity): void {
    setEnvironmentId(scope.environmentId);
    setRejected(!onOpen(scope));
  }

  return (
    <section className={styles.detail} aria-labelledby="selected-project">
      <EnvironmentHeader
        {...inspection}
        environments={environments}
        name={project.name}
        copy={copy}
        onActivate={activate}
        onInspect={(id) => {
          setEnvironmentId(id);
          setRejected(false);
        }}
      />
      {rejected && <p role="alert">{copy.rejected}</p>}
      <Tabs
        activationMode="manual"
        value={section}
        onValueChange={(value) => onSectionChange(project, value)}
        className={styles.sectionWorkspace}
      >
        <TabsList aria-label={project.name} className={styles.sections}>
          {projectSections.map((id) => (
            <TabsTrigger key={id} value={id}>
              {copy[id]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent key={section} value={section} className={styles.sectionPanel}>
          <ProjectSectionContent detail={detail} inspection={inspection} activate={activate} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
