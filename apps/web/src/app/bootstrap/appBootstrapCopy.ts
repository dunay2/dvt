/** Owned concern: resolve locale-aware copy for the pre-React app bootstrap domain. */
import { resolveCopyLanguage } from '../copyLanguage';
import { resolveString, type LocalizableString } from '../plugins/contracts/PluginManifest';
import { getApplicationLanguage } from '../stores/applicationLanguageStore';

export type AppBootstrapLanguage = 'en' | 'es';

export type AppBootstrapCopy = Readonly<{
  startupStatusLabel: string;
  preparingTitle: string;
  sessionChecking: string;
  viewLoading: string;
  blockedTitle: string;
  blockedMessageFallback: string;
  errorTitle: string;
  errorMessageFallback: string;
  retryLabel: string;
  technicalDetailLabel: string;
  completeTitle: string;
  completeMessage: string;
  progressLabel: string;
  versionPrefix: string;
  buildPrefix: string;
  devStartedPrefix: string;
  hydrateLabel: string;
  hydratePendingDetail: string;
  hydrateCompleteDetail: string;
  servicesLabel: string;
  servicesPendingDetail: string;
  servicesCompleteDetail: string;
  capabilitiesLabel: string;
  capabilitiesPendingDetail: string;
  capabilitiesCompleteDetail: string;
  capabilitiesFallbackDetail: string;
  healthLabel: string;
  healthPendingDetail: string;
  healthCompleteDetail: string;
  healthFailureFallbackDetail: string;
  routeLabel: string;
  routePendingDetail: string;
  routeCompleteDetail: string;
  routeWaitingForCapabilitiesDetail: string;
  degradedStepDetailSuffix: string;
  failedStepDetailSuffix: string;
  blockedStepDetailSuffix: string;
  errorStepDetailSuffix: string;
}>;

type AppBootstrapCopyKey = keyof AppBootstrapCopy;

const COPY_BY_KEY: Record<AppBootstrapCopyKey, LocalizableString> = {
  startupStatusLabel: {
    key: 'app.bootstrap.startupStatusLabel',
    fallback: 'Raven startup status',
  },
  preparingTitle: { key: 'app.bootstrap.preparingTitle', fallback: 'Preparing Raven' },
  sessionChecking: { key: 'app.bootstrap.sessionChecking', fallback: 'Checking session...' },
  viewLoading: { key: 'app.bootstrap.viewLoading', fallback: 'Loading view…' },
  blockedTitle: {
    key: 'app.bootstrap.blockedTitle',
    fallback: 'Raven is waiting for startup prerequisites',
  },
  blockedMessageFallback: {
    key: 'app.bootstrap.blockedMessageFallback',
    fallback: 'Startup is blocked until the required platform prerequisites are available.',
  },
  errorTitle: {
    key: 'app.bootstrap.errorTitle',
    fallback: 'Raven could not finish startup',
  },
  errorMessageFallback: {
    key: 'app.bootstrap.errorMessageFallback',
    fallback: 'An unexpected startup error occurred.',
  },
  retryLabel: { key: 'app.bootstrap.retryLabel', fallback: 'Retry' },
  technicalDetailLabel: {
    key: 'app.bootstrap.technicalDetailLabel',
    fallback: 'View technical details',
  },
  completeTitle: { key: 'app.bootstrap.completeTitle', fallback: 'Raven is ready' },
  completeMessage: { key: 'app.bootstrap.completeMessage', fallback: 'Opening the workspace.' },
  progressLabel: { key: 'app.bootstrap.progressLabel', fallback: 'Startup progress' },
  versionPrefix: { key: 'app.bootstrap.versionPrefix', fallback: 'Version' },
  buildPrefix: { key: 'app.bootstrap.buildPrefix', fallback: 'Built' },
  devStartedPrefix: { key: 'app.bootstrap.devStartedPrefix', fallback: 'Vite started' },
  hydrateLabel: { key: 'app.bootstrap.hydrateLabel', fallback: 'Hydrating application' },
  hydratePendingDetail: {
    key: 'app.bootstrap.hydratePendingDetail',
    fallback: 'Mounting the Raven shell',
  },
  hydrateCompleteDetail: {
    key: 'app.bootstrap.hydrateCompleteDetail',
    fallback: 'Application shell mounted',
  },
  servicesLabel: { key: 'app.bootstrap.servicesLabel', fallback: 'Preparing app services' },
  servicesPendingDetail: {
    key: 'app.bootstrap.servicesPendingDetail',
    fallback: 'Preparing application services',
  },
  servicesCompleteDetail: {
    key: 'app.bootstrap.servicesCompleteDetail',
    fallback: 'Application services ready',
  },
  capabilitiesLabel: {
    key: 'app.bootstrap.capabilitiesLabel',
    fallback: 'Loading runtime capabilities',
  },
  capabilitiesPendingDetail: {
    key: 'app.bootstrap.capabilitiesPendingDetail',
    fallback: 'Loading available capabilities',
  },
  capabilitiesCompleteDetail: {
    key: 'app.bootstrap.capabilitiesCompleteDetail',
    fallback: 'Runtime capabilities loaded',
  },
  capabilitiesFallbackDetail: {
    key: 'app.bootstrap.capabilitiesFallbackDetail',
    fallback: 'Capabilities could not be loaded. Using the fallback shell configuration.',
  },
  healthLabel: { key: 'app.bootstrap.healthLabel', fallback: 'Checking platform health' },
  healthPendingDetail: {
    key: 'app.bootstrap.healthPendingDetail',
    fallback: 'Checking platform health',
  },
  healthCompleteDetail: {
    key: 'app.bootstrap.healthCompleteDetail',
    fallback: 'Platform health settled.',
  },
  healthFailureFallbackDetail: {
    key: 'app.bootstrap.healthFailureFallbackDetail',
    fallback: 'Platform health probes failed during startup.',
  },
  routeLabel: { key: 'app.bootstrap.routeLabel', fallback: 'Preparing initial route' },
  routePendingDetail: {
    key: 'app.bootstrap.routePendingDetail',
    fallback: 'Preparing the workspace',
  },
  routeCompleteDetail: {
    key: 'app.bootstrap.routeCompleteDetail',
    fallback: 'Initial route is ready',
  },
  routeWaitingForCapabilitiesDetail: {
    key: 'app.bootstrap.routeWaitingForCapabilitiesDetail',
    fallback: 'Waiting for runtime capabilities before route readiness.',
  },
  degradedStepDetailSuffix: {
    key: 'app.bootstrap.degradedStepDetailSuffix',
    fallback: 'settled with degraded startup conditions.',
  },
  failedStepDetailSuffix: {
    key: 'app.bootstrap.failedStepDetailSuffix',
    fallback: 'failed but does not block shell startup.',
  },
  blockedStepDetailSuffix: {
    key: 'app.bootstrap.blockedStepDetailSuffix',
    fallback: 'is blocked by a required startup prerequisite.',
  },
  errorStepDetailSuffix: {
    key: 'app.bootstrap.errorStepDetailSuffix',
    fallback: 'failed during startup.',
  },
};

const SPANISH_COPY: AppBootstrapCopy = {
  startupStatusLabel: 'Estado de arranque de Raven',
  preparingTitle: 'Preparando Raven',
  sessionChecking: 'Comprobando sesión…',
  viewLoading: 'Cargando vista…',
  blockedTitle: 'Raven esta esperando prerrequisitos de arranque',
  blockedMessageFallback:
    'El arranque esta bloqueado hasta que los prerrequisitos de plataforma esten disponibles.',
  errorTitle: 'Raven no pudo terminar el arranque',
  errorMessageFallback: 'Se produjo un error inesperado durante el arranque.',
  retryLabel: 'Reintentar',
  technicalDetailLabel: 'Ver detalle técnico',
  completeTitle: 'Raven esta listo',
  completeMessage: 'Abriendo el workspace.',
  progressLabel: 'Progreso de arranque',
  versionPrefix: 'Versión',
  buildPrefix: 'Compilado',
  devStartedPrefix: 'Inicio de Vite',
  hydrateLabel: 'Hidratando la aplicacion',
  hydratePendingDetail: 'Cargando la interfaz',
  hydrateCompleteDetail: 'Interfaz cargada',
  servicesLabel: 'Preparando servicios de aplicacion',
  servicesPendingDetail: 'Preparando los servicios',
  servicesCompleteDetail: 'Servicios preparados',
  capabilitiesLabel: 'Cargando capacidades de runtime',
  capabilitiesPendingDetail: 'Cargando las capacidades disponibles',
  capabilitiesCompleteDetail: 'Capacidades cargadas',
  capabilitiesFallbackDetail:
    'No se pudieron cargar las capacidades. Se usa la configuracion fallback de la shell.',
  healthLabel: 'Comprobando salud de plataforma',
  healthPendingDetail: 'Comprobando el estado de la plataforma',
  healthCompleteDetail: 'Comprobación de la plataforma terminada',
  healthFailureFallbackDetail:
    'Las comprobaciones de salud de plataforma fallaron durante el arranque.',
  routeLabel: 'Preparando ruta inicial',
  routePendingDetail: 'Preparando el espacio de trabajo',
  routeCompleteDetail: 'Ruta inicial preparada',
  routeWaitingForCapabilitiesDetail:
    'Esperando las capacidades de runtime antes de resolver la ruta.',
  degradedStepDetailSuffix: 'quedo resuelto con condiciones de arranque degradadas.',
  failedStepDetailSuffix: 'fallo pero no bloquea el arranque de la shell.',
  blockedStepDetailSuffix: 'esta bloqueado por un prerrequisito de arranque requerido.',
  errorStepDetailSuffix: 'fallo durante el arranque.',
};

const LOCALIZED_COPY_BY_LANGUAGE: Record<AppBootstrapLanguage, AppBootstrapCopy | null> = {
  en: null,
  es: SPANISH_COPY,
};

export function resolveAppBootstrapCopy(
  locale: string = getApplicationLanguage()
): AppBootstrapCopy {
  const localizedCopy = LOCALIZED_COPY_BY_LANGUAGE[resolveCopyLanguage(locale)];
  if (localizedCopy) {
    return localizedCopy;
  }

  return Object.fromEntries(
    Object.entries(COPY_BY_KEY).map(([key, value]) => [key, resolveString(value, locale)])
  ) as AppBootstrapCopy;
}
