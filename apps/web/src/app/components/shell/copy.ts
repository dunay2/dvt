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
    fallback: 'Version and timestamp for this Raven session.',
  },
  aboutClose: { key: 'shell.about.close', fallback: 'Close' },
  aboutVersionLabel: { key: 'shell.about.versionLabel', fallback: 'Version' },
  aboutBuildDateLabel: { key: 'shell.about.buildDateLabel', fallback: 'Build date' },
  aboutDevStartedAtLabel: { key: 'shell.about.devStartedAtLabel', fallback: 'Vite started' },
  aboutBuildDateUnavailable: { key: 'shell.about.buildDateUnavailable', fallback: 'Not published' },
  workspacePanels: { key: 'shell.workspacePanels', fallback: 'Panels' },
  moreNavigation: { key: 'shell.moreNavigation', fallback: 'More' },
  globalNavigation: { key: 'shell.globalNavigation', fallback: 'Navigation' },
  workspaceContext: { key: 'shell.workspaceContext', fallback: 'Workspace context' },
  switchWorkspace: { key: 'shell.switchWorkspace', fallback: 'Change workspace' },
  openWorkspace: { key: 'shell.openWorkspace', fallback: 'Open {project} in {environment}' },
  projectUnavailable: {
    key: 'shell.projectUnavailable',
    fallback: 'That project is not available in this session.',
  },
  projectCode: { key: 'shell.projectCode', fallback: 'Git' },
  modelAction: { key: 'shell.modelAction', fallback: 'Model' },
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
  feedbackHistoryTitle: { key: 'shell.feedbackHistory.title', fallback: 'Session notices' },
  feedbackHistoryPrincipal: { key: 'shell.feedbackHistory.principal', fallback: 'By {principal}' },
  feedbackHistoryEmpty: {
    key: 'shell.feedbackHistory.empty',
    fallback: 'No notices in this session.',
  },
  feedbackHistorySuccess: { key: 'shell.feedbackHistory.success', fallback: 'Completed' },
  feedbackHistoryError: { key: 'shell.feedbackHistory.error', fallback: 'Error' },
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
  tenantScope: { key: 'shell.tenantScope', fallback: 'Organization' },
  projectScope: { key: 'shell.projectScope', fallback: 'Project' },
  environmentScope: { key: 'shell.environmentScope', fallback: 'Environment' },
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
  completedRunTemplate: { key: 'shell.completedRunTemplate', fallback: 'Completed {runId}' },
  failedRunTemplate: { key: 'shell.failedRunTemplate', fallback: 'Failed {runId}' },
  cancelledRunTemplate: { key: 'shell.cancelledRunTemplate', fallback: 'Cancelled {runId}' },
  viewRunResult: { key: 'shell.viewRunResult', fallback: 'Completed · View result' },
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
  aboutDescription: 'Versión y fecha de esta sesión de Raven.',
  aboutClose: 'Cerrar',
  aboutVersionLabel: 'Versión',
  aboutBuildDateLabel: 'Fecha de compilación',
  aboutDevStartedAtLabel: 'Inicio de Vite',
  aboutBuildDateUnavailable: 'No publicada',
  workspacePanels: 'Paneles',
  moreNavigation: 'Más',
  globalNavigation: 'Navegación',
  workspaceContext: 'Contexto del proyecto',
  switchWorkspace: 'Cambiar espacio de trabajo',
  openWorkspace: 'Abrir {project} en {environment}',
  projectUnavailable: 'Ese proyecto no está disponible en esta sesión.',
  projectCode: 'Git',
  modelAction: 'Modelar',
  modelSqlView: 'SQL',
  modelViewUnavailable: 'Abre primero un espacio Canvas',
  modelViewBusy: 'Se está aplicando la propuesta SQL',
  viewOptions: 'Opciones de vista',
  language: 'Idioma',
  languageEnglish: 'Inglés',
  languageSpanish: 'Español',
  operationalDrawer: 'Operaciones',
  operationalDrawerLog: 'Registro',
  feedbackHistoryTitle: 'Avisos de la sesión',
  feedbackHistoryPrincipal: 'Por {principal}',
  feedbackHistoryEmpty: 'Aún no hay avisos en esta sesión.',
  feedbackHistorySuccess: 'Completado',
  feedbackHistoryError: 'Error',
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
  tenantScope: 'Organización',
  projectScope: 'Proyecto',
  environmentScope: 'Entorno',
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
  completedRunTemplate: 'Completada {runId}',
  failedRunTemplate: 'Fallida {runId}',
  cancelledRunTemplate: 'Cancelada {runId}',
  viewRunResult: 'Completada · Ver resultado',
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
