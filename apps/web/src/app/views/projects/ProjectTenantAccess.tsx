/** Display the selected organization's project grants from the server catalog. */
import { Button } from '../../components/ui/button';
import type { ProjectOnboardingCatalog } from '../../services/projectOnboarding/projectOnboardingService';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import styles from './ProjectsView.module.css';

const messages = {
  en: {
    organization: 'Organization',
    create: 'Create projects',
    createAction: 'Create a project in this organization',
    granted: 'Allowed',
    denied: 'No permission',
    projects: 'Projects you can access',
    noProjects: 'You have no project grants in this organization.',
    noEnvironments: 'No granted environments',
    unavailable: 'You do not have access to this organization.',
  },
  es: {
    organization: 'Organización',
    create: 'Crear proyectos',
    createAction: 'Crear proyecto en esta organización',
    granted: 'Permitido',
    denied: 'Sin permiso',
    projects: 'Proyectos a los que tienes acceso',
    noProjects: 'No tienes proyectos asignados en esta organización.',
    noEnvironments: 'Sin entornos asignados',
    unavailable: 'No tienes acceso a esta organización.',
  },
};

type Props = Readonly<{
  tenantId: string;
  catalog: ProjectOnboardingCatalog;
  onCreateTenantProject: (tenantId: string, trigger: HTMLButtonElement) => void;
}>;

export function ProjectTenantAccess({
  tenantId,
  catalog,
  onCreateTenantProject,
}: Props): JSX.Element {
  const copy = messages[useApplicationLanguageStore((state) => state.language)];
  const tenant = catalog.tenants.find((grant) => grant.tenantId === tenantId);
  if (!tenant) return <p role="status">{copy.unavailable}</p>;
  const projects = catalog.projects.filter((project) => project.tenantId === tenantId);
  return (
    <div className={styles.resource}>
      <dl className={styles.metadata}>
        <div>
          <dt>{copy.organization}</dt>
          <dd>{tenant.tenantId}</dd>
        </div>
        <div>
          <dt>{copy.create}</dt>
          <dd>{tenant.canCreateProject ? copy.granted : copy.denied}</dd>
        </div>
      </dl>
      {tenant.canCreateProject && (
        <Button size="sm" onClick={(event) => onCreateTenantProject(tenantId, event.currentTarget)}>
          {copy.createAction}
        </Button>
      )}
      <h3>{copy.projects}</h3>
      {projects.length === 0 ? (
        <p>{copy.noProjects}</p>
      ) : (
        <ul className={styles.environmentList}>
          {projects.map((project) => (
            <li key={project.projectId}>
              <span>{project.name}</span>
              <span>{project.environmentIds.join(', ') || copy.noEnvironments}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
