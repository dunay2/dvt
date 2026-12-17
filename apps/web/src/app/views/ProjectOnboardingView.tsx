/** Present the authorized project catalog before there is an active workspace. */
import { ArrowRight, FolderPlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/ui/button';
import type { ProjectOnboardingService } from '../services/projectOnboarding/projectOnboardingService';
import { ProjectCreationForm } from './projectAdmission/ProjectCreationForm';
import {
  useProjectAdmissionController,
  type ProjectAdmissionBinding,
  type ProjectAdmissionCallbacks,
} from './projectAdmission/useProjectAdmissionController';
import styles from './ProjectOnboardingView.module.css';

type ProjectOnboardingViewProps = ProjectAdmissionCallbacks & {
  readonly service?: ProjectOnboardingService;
};

function AvailableProjects({ controller }: Readonly<{ controller: ProjectAdmissionBinding }>) {
  const { catalog, copy, submissionState } = controller;
  return (
    <ul className={styles.projectList}>
      {catalog?.projects.map((project) => (
        <li className={styles.project} key={JSON.stringify([project.tenantId, project.projectId])}>
          <div className={styles.projectIdentity}>
            <strong>{project.name}</strong>
            <p>{project.description || project.tenantId}</p>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={submissionState === 'submitting'}
            onClick={() => void controller.selectProject(project)}
          >
            {copy.openProjectLabel}
            <ArrowRight aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function ProjectAdmissionContent({
  controller,
}: Readonly<{ controller: ProjectAdmissionBinding }>) {
  const [creating, setCreating] = useState(false);
  const { catalogState, copy } = controller;
  if (catalogState.kind === 'loading') return <p role="status">{copy.loadingMessage}</p>;
  if (catalogState.kind === 'failed') {
    return (
      <div className={styles.content}>
        <p role="alert">{catalogState.message}</p>
        <Button size="sm" variant="outline" onClick={() => void controller.refreshCatalog()}>
          {copy.refreshProjectsLabel}
        </Button>
      </div>
    );
  }

  const firstProject = catalogState.catalog.projects.length === 0;
  if (creating) {
    return (
      <ProjectCreationForm
        className={styles.content}
        controller={controller}
        autoFocusProjectName
        firstProject={firstProject}
        leadingAction={
          <Button
            type="button"
            variant="ghost"
            disabled={controller.submissionState === 'submitting'}
            onClick={() => {
              setCreating(false);
              if (controller.submissionState === 'created') void controller.refreshCatalog();
            }}
          >
            {copy.backToProjectsLabel}
          </Button>
        }
      />
    );
  }

  return (
    <div className={styles.content}>
      <h1 data-slot="project-onboarding-title" className={styles.title}>
        {firstProject ? copy.welcomeTitle : copy.projectsTitle}
      </h1>
      {firstProject && <p className={styles.description}>{copy.welcomeDescription}</p>}
      {!firstProject && <AvailableProjects controller={controller} />}
      {controller.formError && <p role="alert">{controller.formError}</p>}
      <ProjectAdmissionAction
        controller={controller}
        firstProject={firstProject}
        onCreate={() => setCreating(true)}
      />
    </div>
  );
}

function ProjectAdmissionAction({
  controller,
  firstProject,
  onCreate,
}: Readonly<{
  controller: ProjectAdmissionBinding;
  firstProject: boolean;
  onCreate: () => void;
}>) {
  const { copy, canCreateProject } = controller;
  if (!canCreateProject) return firstProject ? <p>{copy.requestProjectAccess}</p> : null;
  return (
    <Button
      className={firstProject ? styles.primaryAction : undefined}
      variant={firstProject ? 'default' : 'outline'}
      onClick={onCreate}
      disabled={controller.submissionState === 'submitting'}
    >
      <FolderPlus aria-hidden="true" />
      {firstProject ? copy.firstProjectAction : copy.newProjectAction}
    </Button>
  );
}

export default function ProjectOnboardingView(props: ProjectOnboardingViewProps): JSX.Element {
  const controller = useProjectAdmissionController(props);
  const showWelcome = controller.catalog?.projects.length === 0;

  return (
    <main data-slot="project-onboarding-root" className={styles.root}>
      <div className={showWelcome ? styles.welcome : styles.panel}>
        {showWelcome && (
          <img
            alt=""
            className={styles.raven}
            src={`${import.meta.env.BASE_URL}favicon/raven-welcome.webp`}
            width={640}
            height={640}
          />
        )}
        <ProjectAdmissionContent controller={controller} />
      </div>
    </main>
  );
}
