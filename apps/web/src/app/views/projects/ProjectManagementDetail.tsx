/** Inspect a catalog row and request an explicit environment activation. */
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import type {
  ProjectDescriptor,
  ProjectOnboardingCatalog,
} from '../../services/projectOnboarding/projectOnboardingService';
import { EnvironmentHeader, GrantedEnvironments } from './ProjectEnvironments';
import { inspectedEnvironment } from './projectManagementModel';
import { ProjectEnvironmentResources } from './ProjectEnvironmentResources';
import { ProjectGitHubBinding } from './ProjectGitHubBinding';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

import {
  projectManagementLocation,
  projectSections,
  type ProjectSection,
} from './projectManagementNavigation';
import { ProjectTenantAccess } from './ProjectTenantAccess';
import { ProjectDescription } from './ProjectDescription';
import { ProjectEnvironmentCreation } from './ProjectEnvironmentCreation';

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
      <>
        <ProjectEnvironmentCreation
          project={project}
          copy={copy}
          onCreated={detail.onProfileSaved}
        />
        <GrantedEnvironments
          environments={detail.environments}
          name={project.name}
          active={detail.active}
          copy={copy}
          onActivate={activate}
        />
      </>
    );
  return (
    <>
      <ProjectEnvironmentResources
        key={inspection.environment?.environmentId}
        section={section}
        copy={copy}
        active={inspection.isActive}
        scope={detail.active}
      />
      {section === 'general' && (
        <>
          <ProjectWorkspaceLinks project={project} copy={copy} active={inspection.isActive} />
          <ProjectGeneral project={project} copy={copy} onSaved={detail.onProfileSaved} />
        </>
      )}
      {section === 'repository' && <ProjectGitHubBinding project={project} copy={copy} />}
    </>
  );
}

function ProjectWorkspaceLinks({
  project,
  copy,
  active,
}: Readonly<{ project: ProjectDescriptor; copy: ProjectManagementCopy; active: boolean }>) {
  if (!active) return null;
  return (
    <nav className={styles.workspaceLinks} aria-label={copy.workspaceLinks}>
      <Button size="sm" variant="outline" asChild>
        <Link to="/canvas">Canvas</Link>
      </Button>
      <Button size="sm" variant="outline" asChild>
        <Link to="/sql">SQL</Link>
      </Button>
      <Button size="sm" variant="outline" asChild>
        <Link to={projectManagementLocation(project, 'connections')}>{copy.connections}</Link>
      </Button>
      <Button size="sm" variant="outline" asChild>
        <Link to="/runs">{copy.runs}</Link>
      </Button>
    </nav>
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
