/**
 * Owned concern: resolve copy for global shell chrome without owning route behavior.
 * @baseline GH-3622: menu responsibility labels must follow the active application language.
 * @decision Extend the existing EN/ES catalog, not component-local strings.
 * @consequence Project and View update reactively without reloading or changing command metadata.
 * @version 1.0.0
 */
import { resolveString, type LocalizableString } from '../../plugins/contracts/PluginManifest';

const COPY_BY_KEY = {
  skipToMainContent: { key: 'shell.skipToMainContent', fallback: 'Skip to main content' },
  shell: { key: 'shell.view', fallback: 'View' },
  aboutCommand: { key: 'shell.about.command', fallback: 'About Raven' },
  aboutTitle: { key: 'shell.about.title', fallback: 'About Raven' },
  aboutDescription: {
    key: 'shell.about.description',
    fallback: 'Compiled application metadata for the running Raven bundle.',
  },
  aboutVersionLabel: { key: 'shell.about.versionLabel', fallback: 'Compiled version' },
  aboutBuildDateLabel: { key: 'shell.about.buildDateLabel', fallback: 'Build date' },
  aboutBuildDateUnavailable: { key: 'shell.about.buildDateUnavailable', fallback: 'Not published' },
  projectSettings: { key: 'shell.projectSettings', fallback: 'Project properties' },
  workspacePanels: { key: 'shell.workspacePanels', fallback: 'Panels' },
  globalNavigation: { key: 'shell.globalNavigation', fallback: 'Navigation' },
  workspaceContext: { key: 'shell.workspaceContext', fallback: 'Workspace context' },
  currentProject: { key: 'shell.currentProject', fallback: 'Current project' },
  availableProjects: {
    key: 'shell.availableProjects',
    fallback: 'Projects available in this session',
  },
  noAlternativeProjects: {
    key: 'shell.noAlternativeProjects',
    fallback: 'No other project is available in this session.',
  },
  projectUnavailable: {
    key: 'shell.projectUnavailable',
    fallback: 'That project is not available in this session.',
  },
  gitContext: { key: 'shell.gitContext', fallback: 'Git context' },
  projectCode: { key: 'shell.projectCode', fallback: 'Git' },
  semanticView: { key: 'shell.semanticView', fallback: 'Semantic view' },
  modelSqlView: { key: 'shell.modelSqlView', fallback: 'SQL' },
  modelViewUnavailable: {
    key: 'shell.modelViewUnavailable',
    fallback: 'Open a Canvas workspace first',
  },
  modelViewBusy: { key: 'shell.modelViewBusy', fallback: 'The SQL proposal is being applied' },
  viewOptions: { key: 'shell.viewOptions', fallback: 'View options' },
  language: { key: 'shell.language', fallback: 'Language' },
  languageEnglish: { key: 'shell.languageEnglish', fallback: 'English' },
  languageSpanish: { key: 'shell.languageSpanish', fallback: 'Spanish' },
  operationalDrawer: { key: 'shell.operationalDrawer', fallback: 'Operations' },
  operationalDrawerLog: { key: 'shell.operationalDrawer.log', fallback: 'Log' },
  operationalDrawerProblems: { key: 'shell.operationalDrawer.problems', fallback: 'Problems' },
  closeOperationalDrawer: {
    key: 'shell.closeOperationalDrawer',
    fallback: 'Close operational drawer',
  },
  closeOperationalDrawerTab: {
    key: 'shell.closeOperationalDrawerTab',
    fallback: 'Close {tab}',
  },
  restoreOperationalDrawerTabs: {
    key: 'shell.restoreOperationalDrawerTabs',
    fallback: 'Show windows',
  },
  focusMode: { key: 'shell.focusMode', fallback: 'Focus Mode' },
  canvasPalette: { key: 'shell.canvasPalette', fallback: 'Canvas background' },
  canvasColorHexValue: { key: 'shell.canvasColorHexValue', fallback: 'Hex value' },
  canvasColorInputLabel: {
    key: 'shell.canvasColorInputLabel',
    fallback: 'Set Canvas background hex color',
  },
  gridSize: { key: 'shell.gridSize', fallback: 'Grid size' },
  gridDensityDense: { key: 'shell.gridDensityDense', fallback: 'Dense' },
  gridDensityDefault: { key: 'shell.gridDensityDefault', fallback: 'Default' },
  gridDensitySparse: { key: 'shell.gridDensitySparse', fallback: 'Sparse' },
  resetGrid: { key: 'shell.resetGrid', fallback: 'Reset grid to 20px' },
  tenantScope: { key: 'shell.tenantScope', fallback: 'Tenant' },
  projectScope: { key: 'shell.projectScope', fallback: 'Project' },
  environmentScope: { key: 'shell.environmentScope', fallback: 'Environment' },
  deploymentScope: { key: 'shell.deploymentScope', fallback: 'Deployment adapter' },
  deploymentScopeAria: {
    key: 'shell.deploymentScopeAria',
    fallback: 'Deployment adapter (read only)',
  },
  checking: { key: 'shell.checking', fallback: 'Checking' },
  checkingTooltip: {
    key: 'shell.checkingTooltip',
    fallback: 'Checking platform health endpoints',
  },
  offline: { key: 'shell.offline', fallback: 'Offline' },
  offlineTooltipFallback: {
    key: 'shell.offlineTooltipFallback',
    fallback: 'Unable to reach /healthz',
  },
  degraded: { key: 'shell.degraded', fallback: 'Degraded' },
  degradedTooltipFallback: {
    key: 'shell.degradedTooltipFallback',
    fallback: 'Platform in degraded state',
  },
  restApiLabel: { key: 'shell.restApiLabel', fallback: 'REST API' },
  liveEventsLabel: { key: 'shell.liveEventsLabel', fallback: 'Live events' },
  canvasRunStatusTemplate: {
    key: 'shell.canvasRunStatusTemplate',
    fallback: 'Canvas run status: {status}',
  },
  runningTemplate: { key: 'shell.runningTemplate', fallback: 'Running {runId}' },
  runReady: { key: 'shell.runReady', fallback: 'Ready' },
  previewRequired: { key: 'shell.previewRequired', fallback: 'Preview required' },
  runBlocked: { key: 'shell.runBlocked', fallback: 'Run blocked' },
  runCommand: { key: 'shell.runCommand', fallback: 'Run' },
} satisfies Record<string, LocalizableString>;

export type ShellTopBarCopy = Readonly<Record<keyof typeof COPY_BY_KEY, string>>;

const COPY_ES: ShellTopBarCopy = {
  skipToMainContent: 'Saltar al contenido principal',
  shell: 'Vista',
  aboutCommand: 'Acerca de Raven',
  aboutTitle: 'Acerca de Raven',
  aboutDescription: 'Metadatos compilados del bundle de Raven en ejecución.',
  aboutVersionLabel: 'Versión compilada',
  aboutBuildDateLabel: 'Fecha de build',
  aboutBuildDateUnavailable: 'No publicada',
  projectSettings: 'Propiedades del proyecto',
  workspacePanels: 'Paneles',
  globalNavigation: 'Navegación',
  workspaceContext: 'Contexto del proyecto',
  currentProject: 'Proyecto actual',
  availableProjects: 'Proyectos disponibles en esta sesión',
  noAlternativeProjects: 'No hay otro proyecto disponible en esta sesión.',
  projectUnavailable: 'Ese proyecto no está disponible en esta sesión.',
  gitContext: 'Contexto Git',
  projectCode: 'Git',
  semanticView: 'Vista semántica',
  modelSqlView: 'SQL',
  modelViewUnavailable: 'Abre primero un espacio Canvas',
  modelViewBusy: 'Se está aplicando la propuesta SQL',
  viewOptions: 'Opciones de vista',
  language: 'Idioma',
  languageEnglish: 'Inglés',
  languageSpanish: 'Español',
  operationalDrawer: 'Operaciones',
  operationalDrawerLog: 'Registro',
  operationalDrawerProblems: 'Problemas',
  closeOperationalDrawer: 'Cerrar panel de operaciones',
  closeOperationalDrawerTab: 'Cerrar {tab}',
  restoreOperationalDrawerTabs: 'Mostrar ventanas',
  focusMode: 'Modo foco',
  canvasPalette: 'Fondo del canvas',
  canvasColorHexValue: 'Valor hexadecimal',
  canvasColorInputLabel: 'Establecer el color hexadecimal del fondo del Canvas',
  gridSize: 'Tamaño de rejilla',
  gridDensityDense: 'Densa',
  gridDensityDefault: 'Predeterminada',
  gridDensitySparse: 'Dispersa',
  resetGrid: 'Restablecer rejilla a 20px',
  tenantScope: 'Tenant',
  projectScope: 'Proyecto',
  environmentScope: 'Entorno',
  deploymentScope: 'Adaptador de despliegue',
  deploymentScopeAria: 'Adaptador de despliegue (solo lectura)',
  checking: 'Comprobando',
  checkingTooltip: 'Comprobando endpoints de salud de la plataforma',
  offline: 'Sin conexión',
  offlineTooltipFallback: 'No se puede alcanzar /healthz',
  degraded: 'Degradado',
  degradedTooltipFallback: 'Plataforma en estado degradado',
  restApiLabel: 'API REST',
  liveEventsLabel: 'Eventos en vivo',
  canvasRunStatusTemplate: 'Estado de ejecución del Canvas: {status}',
  runningTemplate: 'Ejecutando {runId}',
  runReady: 'Lista',
  previewRequired: 'Vista previa obligatoria',
  runBlocked: 'Ejecución bloqueada',
  runCommand: 'Ejecutar',
};

function resolveShellTopBarLanguage(locale?: string): 'en' | 'es' {
  return locale?.trim().toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function resolveShellTopBarCopy(locale?: string): ShellTopBarCopy {
  if (resolveShellTopBarLanguage(locale) === 'es') {
    return COPY_ES;
  }

  return Object.fromEntries(
    Object.entries(COPY_BY_KEY).map(([key, value]) => [key, resolveString(value, locale)])
  ) as ShellTopBarCopy;
}
