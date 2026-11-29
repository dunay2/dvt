/** Inspect a catalog row and request an explicit environment activation. */
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import type { ProjectDescriptor } from '../../services/projectOnboarding/projectOnboardingService';
import { sameWorkspaceScopeIdentity } from '../../services/session/workspaceScopeSelectionPort';
import { ProjectEnvironmentResources, type ProjectSection } from './ProjectEnvironmentResources';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

const SECTIONS: readonly ProjectSection[] = [
  'general',
  'environments',
  'repository',
  'connections',
];

function GrantedEnvironments({
  environments,
  active,
  copy,
}: Readonly<{
  environments: readonly WorkspaceScopeIdentity[];
  active: WorkspaceScopeIdentity;
  copy: ProjectManagementCopy;
}>): JSX.Element {
  if (environments.length === 0) return <p>{copy.noEnvironments}</p>;
  return (
    <ul className={styles.connectionList}>
      {environments.map((scope) => (
        <li key={scope.environmentId}>
          {scope.environmentId}
          {sameWorkspaceScopeIdentity(scope, active) && (
            <span className={styles.active}> · {copy.active}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ProjectManagementDetail({
  project,
  environments,
  active,
  copy,
  onOpen,
}: Readonly<{
  project: ProjectDescriptor;
  environments: readonly WorkspaceScopeIdentity[];
  active: WorkspaceScopeIdentity;
  copy: ProjectManagementCopy;
  onOpen: (scope: WorkspaceScopeIdentity) => boolean;
}>): JSX.Element {
  const [section, setSection] = useState<ProjectSection>('general');
  const [environmentId, setEnvironmentId] = useState<string | undefined>();
  const [rejected, setRejected] = useState(false);
  const activeGrant = environments.find((scope) => sameWorkspaceScopeIdentity(scope, active));
  const environment =
    environments.find((scope) => scope.environmentId === environmentId) ??
    activeGrant ??
    environments[0];
  const inspectedEnvironmentIsActive =
    environment != null && sameWorkspaceScopeIdentity(environment, active);

  return (
    <section className={styles.detail} aria-labelledby="selected-project">
      <div className={styles.detailHeader}>
        <div>
          <h2 id="selected-project">{project.name}</h2>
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
                setEnvironmentId(event.target.value);
                setRejected(false);
              }}
            >
              {environments.map((scope) => (
                <option key={scope.environmentId} value={scope.environmentId}>
                  {scope.environmentId}
                </option>
              ))}
            </select>
          </label>
          <Button
            disabled={environment == null}
            onClick={() => {
              if (environment != null) setRejected(!onOpen(environment));
            }}
          >
            {copy.open}
          </Button>
        </div>
      </div>
      {rejected && <p role="alert">{copy.rejected}</p>}
      <div role="group" aria-label={copy.title} className={styles.sections}>
        {SECTIONS.map((id) => (
          <Button
            key={id}
            size="sm"
            variant={section === id ? 'secondary' : 'ghost'}
            aria-pressed={section === id}
            onClick={() => setSection(id)}
          >
            {copy[id]}
          </Button>
        ))}
      </div>
      {section === 'general' && (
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
      )}
      {section === 'environments' && (
        <GrantedEnvironments environments={environments} active={active} copy={copy} />
      )}
      <ProjectEnvironmentResources
        section={section}
        copy={copy}
        active={inspectedEnvironmentIsActive}
      />
    </section>
  );
}
