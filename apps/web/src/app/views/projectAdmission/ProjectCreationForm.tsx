/** Owned concern: present project creation using its admission binding. */
import { PROJECT_DESCRIPTION_MAX_LENGTH } from '@dvt/contracts';
import { FolderPlus, LoaderCircle } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import { Button } from '../../components/ui/button';
import { Textarea } from '../../components/ui/textarea';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import type { ProjectOnboardingCopy } from '../projectOnboardingCopy';
import type { ProjectAdmissionBinding } from './useProjectAdmissionController';
import styles from './ProjectCreationForm.module.css';

type ProjectCreationFormProps = Readonly<{
  controller: Omit<ProjectAdmissionBinding, 'catalog' | 'refreshCatalog' | 'selectProject'>;
  copy?: ProjectOnboardingCopy;
  className?: string;
  contentClassName?: string;
  dataSlot?: string;
  showCatalogStatus?: boolean;
  showProjectNameHelp?: boolean;
  showTitle?: boolean;
  autoFocusProjectName?: boolean;
  firstProject?: boolean;
  leadingAction?: ReactNode;
  renderActions?: (actions: ReactNode) => ReactNode;
}>;

function ProjectOrganization({
  controller,
  copy,
}: Readonly<{
  controller: ProjectCreationFormProps['controller'];
  copy: ProjectOnboardingCopy;
}>): JSX.Element | null {
  if (controller.fixedTenantId) {
    return (
      <div className={styles.field}>
        <span>{copy.organizationLabel}</span>
        <strong>{controller.fixedTenantId}</strong>
      </div>
    );
  }
  if (controller.catalogState.kind !== 'ready' || !controller.selectedTenantId) return null;
  if (!controller.hasMultipleOrganizations) {
    return (
      <div className={styles.field}>
        <span>{copy.organizationLabel}</span>
        <strong>{controller.selectedTenantId}</strong>
      </div>
    );
  }
  return (
    <Label className={styles.field}>
      <span>{copy.organizationLabel}</span>
      <select
        className={styles.organization}
        name="tenantId"
        disabled={controller.submissionState !== 'idle'}
        onChange={(event) => controller.setSelectedTenantId(event.target.value)}
        value={controller.selectedTenantId}
      >
        {controller.catalogState.catalog.tenants.map(({ tenantId, canCreateProject }) => (
          <option key={tenantId} value={tenantId} disabled={!canCreateProject}>
            {tenantId}
          </option>
        ))}
      </select>
    </Label>
  );
}

function ProjectCreationFields({
  controller,
  copy,
  autoFocusProjectName,
  showProjectNameHelp,
  firstProject,
}: Readonly<{
  controller: ProjectCreationFormProps['controller'];
  copy: ProjectOnboardingCopy;
  autoFocusProjectName: boolean;
  showProjectNameHelp: boolean;
  firstProject: boolean;
}>): JSX.Element {
  const projectNameHelpId = useId();
  const projectNameInputId = `${projectNameHelpId}-input`;
  return (
    <>
      <ProjectOrganization controller={controller} copy={copy} />
      <div className={styles.field}>
        <Label htmlFor={projectNameInputId}>{copy.projectNameLabel}</Label>
        <Input
          aria-describedby={showProjectNameHelp ? projectNameHelpId : undefined}
          autoFocus={autoFocusProjectName}
          className={styles.input}
          id={projectNameInputId}
          name="projectName"
          disabled={controller.submissionState !== 'idle'}
          onChange={(event) => controller.setProjectName(event.target.value)}
          placeholder={copy.projectNamePlaceholder}
          value={controller.projectName}
        />
        {showProjectNameHelp ? (
          <span className={styles.help} data-slot="project-name-help" id={projectNameHelpId}>
            {copy.projectNameHelpText}
          </span>
        ) : null}
      </div>
      {firstProject ? (
        <div className={styles.field}>
          <span>{copy.initialEnvironmentLabel}</span>
          <strong>{copy.developmentEnvironment}</strong>
        </div>
      ) : (
        <ProjectOptionalFields controller={controller} copy={copy} />
      )}
      {!controller.canCreateProject ? (
        <div className={styles.warning} role="alert">
          {copy.creationUnavailableMessage}
        </div>
      ) : null}
      {controller.formError ? (
        <div className={styles.error} role="alert">
          {controller.formError}
        </div>
      ) : null}
    </>
  );
}

function ProjectOptionalFields({
  controller,
  copy,
}: Readonly<{
  controller: ProjectCreationFormProps['controller'];
  copy: ProjectOnboardingCopy;
}>): JSX.Element {
  const environmentInputId = useId();
  const environmentHelpId = `${environmentInputId}-help`;
  return (
    <>
      <div className={styles.field}>
        <Label htmlFor={environmentInputId}>{copy.initialEnvironmentLabel}</Label>
        <Input
          id={environmentInputId}
          aria-describedby={environmentHelpId}
          className={styles.input}
          name="initialEnvironmentId"
          value={controller.initialEnvironmentId}
          disabled={controller.submissionState !== 'idle'}
          onChange={(event) => controller.setInitialEnvironmentId(event.currentTarget.value)}
        />
        <span id={environmentHelpId} className={styles.help}>
          {copy.environmentIdentifierHint}
        </span>
      </div>
      <Label className={styles.field}>
        <span>{copy.projectDescriptionLabel}</span>
        <Textarea
          className={styles.input}
          name="description"
          rows={3}
          value={controller.description}
          maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
          disabled={controller.submissionState !== 'idle'}
          onChange={(event) => controller.setDescription(event.target.value)}
        />
      </Label>
    </>
  );
}

function ProjectCatalogStatus({
  state,
  loading,
}: Readonly<{
  state: ProjectAdmissionBinding['catalogState'];
  loading: string;
}>): JSX.Element | null {
  if (state.kind === 'failed')
    return (
      <div className={styles.error} role="alert">
        {state.message}
      </div>
    );
  if (state.kind === 'ready') return null;
  return (
    <div className={styles.status} role="status">
      <LoaderCircle className={styles.spinner} aria-hidden="true" />
      {loading}
    </div>
  );
}

export function ProjectCreationForm({
  controller,
  copy = controller.copy,
  className,
  contentClassName = styles.fields,
  dataSlot = 'project-onboarding-form',
  showCatalogStatus = false,
  showProjectNameHelp = false,
  showTitle = true,
  autoFocusProjectName = false,
  firstProject = false,
  leadingAction,
  renderActions,
}: ProjectCreationFormProps): JSX.Element {
  const actions = (
    <>
      {leadingAction}
      <Button className={styles.submit} disabled={!controller.canSubmit} type="submit">
        {controller.submissionState === 'submitting' ? (
          <LoaderCircle className={styles.spinner} aria-hidden="true" />
        ) : (
          <FolderPlus className={styles.icon} aria-hidden="true" />
        )}
        {copy.createProjectLabel}
      </Button>
    </>
  );

  return (
    <form
      className={className}
      data-slot={dataSlot}
      onSubmit={(event) => void controller.createProject(event)}
    >
      <div className={contentClassName} data-slot="project-creation-fields">
        {showTitle ? <h2 className={styles.title}>{copy.createProjectTitle}</h2> : null}
        {showCatalogStatus && (
          <ProjectCatalogStatus state={controller.catalogState} loading={copy.loadingMessage} />
        )}
        {controller.catalogState.kind === 'ready' ? (
          <ProjectCreationFields
            controller={controller}
            copy={copy}
            autoFocusProjectName={autoFocusProjectName}
            showProjectNameHelp={showProjectNameHelp}
            firstProject={firstProject}
          />
        ) : null}
      </div>
      {controller.catalogState.kind === 'ready' ? (
        renderActions ? (
          renderActions(actions)
        ) : (
          <div className={styles.actions} data-slot="project-creation-actions">
            {actions}
          </div>
        )
      ) : null}
    </form>
  );
}
