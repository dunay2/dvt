/** Inspect a catalog row and request an explicit environment activation. */
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';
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
  const [environmentId, setEnvironmentId] = useState<string | undefined>();
  const [rejected, setRejected] = useState(false);
  const { activeGrant, environment, isActive } = inspectedEnvironment(
    environments,
    active,
    environmentId
  );

  function activate(scope: WorkspaceScopeIdentity): void {
    setEnvironmentId(scope.environmentId);
    setRejected(!onOpen(scope));
  }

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
          {!isActive && (
            <Button
              size="sm"
              disabled={environment == null}
              onClick={() => {
                if (environment) activate(environment);
              }}
            >
              {copy.open}
            </Button>
          )}
        </div>
      </div>
      {rejected && <p role="alert">{copy.rejected}</p>}
      <Tabs defaultValue="general" className={styles.sectionWorkspace}>
        <TabsList aria-label={project.name} className={styles.sections}>
          {SECTIONS.map((id) => (
            <TabsTrigger key={id} value={id}>
              {copy[id]}
            </TabsTrigger>
          ))}
        </TabsList>
        {SECTIONS.map((section) => (
          <TabsContent key={section} value={section} className={styles.sectionPanel}>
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
              <GrantedEnvironments
                environments={environments}
                active={active}
                copy={copy}
                onActivate={activate}
              />
            )}
            <ProjectEnvironmentResources
              key={environment?.environmentId}
              section={section}
              copy={copy}
              active={isActive}
            />
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
