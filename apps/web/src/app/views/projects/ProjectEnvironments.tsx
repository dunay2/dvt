/** Select and activate environments granted for the inspected project. */
import { Button } from '../../components/ui/button';
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import { sameWorkspaceScopeIdentity } from '../../services/session/workspaceScopeSelectionPort';
import type { inspectedEnvironment } from './projectManagementModel';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

function openLabel(copy: ProjectManagementCopy, name: string, environmentId: string): string {
  return copy.open.replace('{project}', () => name).replace('{environment}', () => environmentId);
}

export function GrantedEnvironments({
  environments,
  name,
  active,
  copy,
  onActivate,
}: Readonly<{
  environments: readonly WorkspaceScopeIdentity[];
  name: string;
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
              {openLabel(copy, name, scope.environmentId)}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

type EnvironmentHeaderProps = ReturnType<typeof inspectedEnvironment> &
  Readonly<{
    environments: readonly WorkspaceScopeIdentity[];
    name: string;
    copy: ProjectManagementCopy;
    onInspect: (id: string) => void;
    onActivate: (scope: WorkspaceScopeIdentity) => void;
  }>;

export function EnvironmentHeader({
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
        {!isActive && environment && (
          <Button
            size="sm"
            className={styles.primaryAction}
            onClick={() => onActivate(environment)}
          >
            {openLabel(copy, name, environment.environmentId)}
          </Button>
        )}
      </div>
    </div>
  );
}
