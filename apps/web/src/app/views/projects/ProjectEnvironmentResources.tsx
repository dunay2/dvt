/** Present verified metadata for the active project environment. */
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
}: Readonly<{
  section: Exclude<ProjectSection, 'environments' | 'tenant'>;
  copy: ProjectManagementCopy;
  active: boolean;
}>): JSX.Element {
  if (!active) return <p className={styles.muted}>{copy.scopeNotice}</p>;
  if (section === 'documentation' || section === 'configuration')
    return <ProjectArtifactPanel section={section} copy={copy} />;
  if (section === 'repository') return <ProjectRepository copy={copy} />;
  return <ProjectConnections copy={copy} expand={section === 'connections'} />;
}
