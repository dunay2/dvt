/** Present searchable catalog rows independently of the workspace activation command. */
import { Folder, Search } from 'lucide-react';
import { Button } from '../../components/ui/button';
import type { ProjectDescriptor } from '../../services/projectOnboarding/projectOnboardingService';
import type { ProjectManagementCopy } from './projectManagementCopy';
import { projectIdentityKey } from './projectManagementModel';
import styles from './ProjectsView.module.css';

export function ProjectManagementList({
  projects,
  activeKey,
  inspectedKey,
  copy,
  query,
  onQuery,
  recentOnly,
  onFilter,
  onInspect,
}: Readonly<{
  projects: readonly ProjectDescriptor[];
  activeKey: string;
  inspectedKey?: string;
  copy: ProjectManagementCopy;
  query: string;
  onQuery: (query: string) => void;
  recentOnly: boolean;
  onFilter: (recent: boolean) => void;
  onInspect: (project: ProjectDescriptor) => void;
}>): JSX.Element {
  return (
    <aside className={styles.sidebar} aria-label={copy.title}>
      <label className={styles.search}>
        <Search aria-hidden="true" size={16} />
        <input
          type="search"
          aria-label={copy.search}
          placeholder={copy.search}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </label>
      <div className={styles.filters}>
        <Button
          size="sm"
          variant={recentOnly ? 'ghost' : 'secondary'}
          aria-pressed={!recentOnly}
          onClick={() => onFilter(false)}
        >
          {copy.all}
        </Button>
        <Button
          size="sm"
          variant={recentOnly ? 'secondary' : 'ghost'}
          aria-pressed={recentOnly}
          onClick={() => onFilter(true)}
        >
          {copy.recent}
        </Button>
      </div>
      {projects.length === 0 ? (
        <p className={styles.muted}>{copy.emptyFilter}</p>
      ) : (
        <ul className={styles.projects}>
          {projects.map((project) => {
            const key = projectIdentityKey(project);
            return (
              <li key={key}>
                <button
                  type="button"
                  className={styles.project}
                  aria-pressed={key === inspectedKey}
                  onClick={() => onInspect(project)}
                >
                  <Folder aria-hidden="true" size={16} />
                  <span className={styles.projectText}>
                    <strong>{project.name}</strong>
                    <span>{project.description || project.tenantId}</span>
                  </span>
                  {key === activeKey && <span className={styles.active}>{copy.active}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
