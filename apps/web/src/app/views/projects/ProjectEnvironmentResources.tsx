/** Present verified metadata for the active project environment. */
import { useSessionStore } from '../../stores/sessionStore';
import type { WorkspaceScopeIdentity } from '../../ports/workspaceScopeSelection';
import { ProjectConnections } from './ProjectConnections';
import { ProjectRepository } from './ProjectRepository';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

import { ProjectArtifactPanel } from './ProjectArtifactPanel';
import type { ProjectSection } from './projectManagementNavigation';

export function ProjectEnvironmentResources({
  section,
  copy,
  active,
  scope,
}: Readonly<{
  section: Exclude<ProjectSection, 'environments' | 'tenant'>;
  copy: ProjectManagementCopy;
  active: boolean;
  scope: WorkspaceScopeIdentity;
}>): JSX.Element {
  const targetAdapter = useSessionStore((state) => state.targetAdapter);
  if (!active) return <p className={styles.muted}>{copy.scopeNotice}</p>;
  if (section === 'configuration') {
    return (
      <>
        <dl className={styles.metadata}>
          <div>
            <dt>{copy.executionAdapter}</dt>
            <dd>{targetAdapter}</dd>
          </div>
        </dl>
        <ProjectArtifactPanel section={section} copy={copy} />
      </>
    );
  }
  if (section === 'documentation') return <ProjectArtifactPanel section={section} copy={copy} />;
  if (section === 'repository') return <ProjectRepository copy={copy} />;
  return <ProjectConnections copy={copy} expand={section === 'connections'} scope={scope} />;
}
