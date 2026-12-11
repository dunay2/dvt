/** Compose the protected Projects screen from catalog, details and creation surfaces. */
import { useRef } from 'react';
import { ArrowRight, FolderPlus } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { ProjectCreationDialog } from '../projectAdmission/ProjectCreationDialog';
import { ProjectManagementDetail } from './ProjectManagementDetail';
import { ProjectManagementList } from './ProjectManagementList';
import { projectEnvironments, projectIdentityKey } from './projectManagementModel';
import { useProjectsManagement } from './useProjectsManagement';
import styles from './ProjectsView.module.css';

type Management = ReturnType<typeof useProjectsManagement>;

type StartProjectCreation = (tenantId: string | undefined, trigger: HTMLButtonElement) => void;

function ProjectsCatalog({
  management,
  openCreation,
}: Readonly<{
  management: Management;
  openCreation: StartProjectCreation;
}>): JSX.Element {
  const { catalog, copy, inspected, selection } = management;
  if (catalog.status === 'loading') return <p role="status">{copy.loading}</p>;
  if (catalog.status === 'failed') {
    return (
      <div className={styles.resource}>
        <p role="alert">{copy.unavailable}</p>
        <Button variant="outline" onClick={management.reload}>
          {copy.retry}
        </Button>
      </div>
    );
  }
  return (
    <div className={styles.layout}>
      <ProjectManagementList
        projects={management.visible}
        inspectedKey={inspected == null ? undefined : projectIdentityKey(inspected)}
        activeKey={management.activeKey}
        copy={copy}
        {...management.filters}
        onInspect={management.inspect}
      />
      {inspected == null ? (
        <p className={styles.detail}>{copy.choose}</p>
      ) : (
        <ProjectManagementDetail
          key={projectIdentityKey(inspected)}
          project={inspected}
          section={management.navigation.section}
          onSectionChange={management.navigation.changeSection}
          onProfileSaved={management.reload}
          catalog={catalog.data}
          onCreateTenantProject={openCreation}
          environments={projectEnvironments(inspected, selection.availableScopes)}
          active={selection.selectedScope}
          copy={copy}
          onOpen={management.open}
        />
      )}
    </div>
  );
}

export default function ProjectsView(): JSX.Element {
  const management = useProjectsManagement();
  const { copy, selection, catalog, creation } = management;
  const creationTrigger = useRef<HTMLButtonElement | null>(null);
  const newProjectButton = useRef<HTMLButtonElement>(null);
  function openCreation(tenantId: string | undefined, trigger: HTMLButtonElement): void {
    creationTrigger.current = trigger;
    creation.start(tenantId);
  }
  const { tenantId, projectId, environmentId } = selection.selectedScope;
  const environment = environmentId === 'dev' ? copy.development : environmentId;
  const canCreate =
    catalog.status === 'ready' && catalog.data.tenants.some((tenant) => tenant.canCreateProject);

  return (
    <section className={styles.root} data-slot="projects-screen" aria-labelledby="projects-title">
      <div className={styles.header}>
        <div>
          <h1 id="projects-title">
            <img
              className={styles.brand}
              alt=""
              width={18}
              height={18}
              src={`${import.meta.env.BASE_URL}favicon/raven-mark.png`}
            />
            {copy.title}
          </h1>
          <p>
            {tenantId} › {management.activeName ?? projectId} › {environment}
          </p>
        </div>
        <div className={styles.workspaceLinks}>
          {management.activeName && (
            <Button size="sm" className={styles.primaryAction} asChild>
              <Link to="/canvas">
                {copy.resume
                  .replace('{project}', () => management.activeName ?? projectId)
                  .replace('{environment}', () => environment)}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          )}
          {canCreate && (
            <Button
              data-slot="projects-new-project"
              size="sm"
              variant="outline"
              ref={newProjectButton}
              onClick={(event) => openCreation(undefined, event.currentTarget)}
            >
              <FolderPlus aria-hidden="true" />
              {copy.newProject}
            </Button>
          )}
        </div>
      </div>
      <ProjectsCatalog management={management} openCreation={openCreation} />
      {creation.dialog.open && (
        <ProjectCreationDialog
          {...creation.dialog}
          returnFocusRef={{
            get current() {
              return creationTrigger.current?.isConnected
                ? creationTrigger.current
                : newProjectButton.current;
            },
          }}
        />
      )}
    </section>
  );
}
