/** Owned concern: provide locale-aware first-project onboarding presentation copy. */
import type { ApplicationLanguage } from '../stores/applicationLanguageStore';

export type ProjectOnboardingCopy = Readonly<{
  welcomeTitle: string;
  welcomeDescription: string;
  projectsTitle: string;
  firstProjectAction: string;
  newProjectAction: string;
  requestProjectAccess: string;
  developmentEnvironment: string;
  backToProjectsLabel: string;
  createProjectTitle: string;
  loadingMessage: string;
  organizationLabel: string;
  initialEnvironmentLabel: string;
  environmentIdentifierHint: string;
  projectNameLabel: string;
  projectDescriptionLabel: string;
  projectNameHelpText: string;
  projectNamePlaceholder: string;
  creationUnavailableMessage: string;
  createProjectLabel: string;
  refreshProjectsLabel: string;
  openProjectLabel: string;
  failureMessage: string;
  duplicateProjectNameMessage: string;
  projectCreationConflictMessage: string;
  projectCreationFailureMessage: string;
  projectActivationFailureMessage: string;
  newProjectDialogTitle: string;
  newProjectDialogDescription: string;
  cancelActionLabel: string;
  closeProjectDialogLabel: string;
}>;

const COPY_BY_LANGUAGE: Record<ApplicationLanguage, ProjectOnboardingCopy> = {
  en: {
    welcomeTitle: 'Welcome to Raven',
    welcomeDescription:
      'In a project, you can connect your data, try SQL queries, and turn them into models.',
    projectsTitle: 'Projects',
    firstProjectAction: 'Create my first project',
    newProjectAction: 'New project',
    requestProjectAccess: 'Ask your organization administrator to give you access to a project.',
    developmentEnvironment: 'Development (dev)',
    backToProjectsLabel: 'Back to projects',
    createProjectTitle: 'Create a project',
    loadingMessage: 'Loading project access…',
    organizationLabel: 'Organization',
    initialEnvironmentLabel: 'Initial environment',
    environmentIdentifierHint: 'Use letters, numbers, dots, hyphens or underscores.',
    projectNameLabel: 'Project name',
    projectDescriptionLabel: 'Project description (optional)',
    projectNameHelpText: 'Use a clear, recognizable name.',
    projectNamePlaceholder: 'Orders',
    creationUnavailableMessage: 'Project creation is not granted for this organization.',
    createProjectLabel: 'Create project',
    refreshProjectsLabel: 'Refresh projects',
    openProjectLabel: 'Open project',
    failureMessage: 'Project onboarding failed.',
    duplicateProjectNameMessage:
      'A project with that name already exists in this organization. Choose another name.',
    projectCreationConflictMessage:
      'This project creation request can no longer be confirmed. Close the dialog and try again.',
    projectCreationFailureMessage: 'The project could not be created. Try again.',
    projectActivationFailureMessage:
      'The project was created, but it could not be opened. Refresh projects and open it from the list.',
    newProjectDialogTitle: 'Create a new project',
    newProjectDialogDescription: 'Start from scratch with an empty governed project.',
    cancelActionLabel: 'Cancel',
    closeProjectDialogLabel: 'Close new project dialog',
  },
  es: {
    welcomeTitle: 'Bienvenido a Raven',
    welcomeDescription:
      'En un proyecto puedes conectar tus datos, probar consultas SQL y convertirlas en modelos.',
    projectsTitle: 'Proyectos',
    firstProjectAction: 'Crear mi primer proyecto',
    newProjectAction: 'Nuevo proyecto',
    requestProjectAccess: 'Pide a quien administra tu organización que te dé acceso a un proyecto.',
    developmentEnvironment: 'Desarrollo (dev)',
    backToProjectsLabel: 'Volver a proyectos',
    createProjectTitle: 'Crear un proyecto',
    loadingMessage: 'Cargando acceso a proyectos…',
    organizationLabel: 'Organización',
    initialEnvironmentLabel: 'Entorno inicial',
    environmentIdentifierHint: 'Usa letras, números, puntos, guiones o guiones bajos.',
    projectNameLabel: 'Nombre del proyecto',
    projectDescriptionLabel: 'Descripción del proyecto (opcional)',
    projectNameHelpText: 'Usa un nombre claro y reconocible.',
    projectNamePlaceholder: 'Pedidos',
    creationUnavailableMessage: 'No tienes permiso para crear proyectos en esta organización.',
    createProjectLabel: 'Crear proyecto',
    refreshProjectsLabel: 'Actualizar proyectos',
    openProjectLabel: 'Abrir proyecto',
    failureMessage: 'No se pudo preparar la selección de proyecto.',
    duplicateProjectNameMessage:
      'Ya existe un proyecto con ese nombre en esta organización. Elige otro nombre.',
    projectCreationConflictMessage:
      'Ya no se puede confirmar esta solicitud de creación. Cierra el diálogo e inténtalo de nuevo.',
    projectCreationFailureMessage: 'No se pudo crear el proyecto. Inténtalo de nuevo.',
    projectActivationFailureMessage:
      'El proyecto se creó, pero no se pudo abrir. Actualiza los proyectos y ábrelo desde la lista.',
    newProjectDialogTitle: 'Crea un proyecto',
    newProjectDialogDescription: 'Empieza desde cero con un proyecto vacío y gobernado.',
    cancelActionLabel: 'Cancelar',
    closeProjectDialogLabel: 'Cerrar el diálogo de nuevo proyecto',
  },
};

export function resolveProjectOnboardingCopy(language: ApplicationLanguage): ProjectOnboardingCopy {
  return COPY_BY_LANGUAGE[language];
}
