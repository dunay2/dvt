/** Owned concern: resolve locale-aware copy for the root route error boundary. */
import { resolveString, type LocalizableString } from './plugins/contracts/PluginManifest';
import { detectBrowserLocale } from './browserLocale';
import { resolveCopyLanguage } from './copyLanguage';

export type AppRouteErrorBoundaryLanguage = 'en' | 'es';

export type AppRouteErrorBoundaryCopy = Readonly<{
  brandLabel: string;
  title: string;
  message: string;
  errorLabel: string;
  reloadLabel: string;
  homeLabel: string;
  scopeTitle: string;
  scopeMessage: string;
  retryLabel: string;
  unexpectedRouteError: string;
}>;

const COPY_BY_KEY: Record<keyof AppRouteErrorBoundaryCopy, LocalizableString> = {
  brandLabel: { key: 'app.routeError.brandLabel', fallback: 'Raven' },
  title: {
    key: 'app.routeError.title',
    fallback: 'The application hit an unexpected error.',
  },
  message: {
    key: 'app.routeError.message',
    fallback:
      'The current view could not recover cleanly. Reload the application to restore the shell, or return to the workspace root.',
  },
  errorLabel: { key: 'app.routeError.errorLabel', fallback: 'Error' },
  reloadLabel: { key: 'app.routeError.reloadLabel', fallback: 'Reload application' },
  homeLabel: { key: 'app.routeError.homeLabel', fallback: 'Return to workspace' },
  scopeTitle: { key: 'app.routeError.scopeTitle', fallback: 'Project access needs confirmation' },
  scopeMessage: {
    key: 'app.routeError.scopeMessage',
    fallback:
      'Retry to verify the project and environment without reloading. Execution is blocked until access is confirmed.',
  },
  retryLabel: { key: 'app.routeError.retry', fallback: 'Retry' },
  unexpectedRouteError: {
    key: 'app.routeError.unexpectedRouteError',
    fallback: 'An unexpected route error occurred.',
  },
};

const SPANISH_COPY: AppRouteErrorBoundaryCopy = {
  brandLabel: 'Raven',
  title: 'La aplicación encontró un error inesperado.',
  message:
    'La vista actual no pudo recuperarse correctamente. Recarga la aplicación para restaurar la interfaz o vuelve a la raíz del espacio de trabajo.',
  errorLabel: 'Error',
  reloadLabel: 'Recargar aplicación',
  homeLabel: 'Volver al espacio de trabajo',
  scopeTitle: 'Falta confirmar el acceso al proyecto',
  scopeMessage:
    'Reintenta para comprobar el proyecto y el entorno sin recargar la página. La ejecución seguirá bloqueada hasta confirmar el acceso.',
  retryLabel: 'Reintentar',
  unexpectedRouteError: 'Se produjo un error inesperado en la ruta.',
};

const LOCALIZED_COPY_BY_LANGUAGE: Record<
  AppRouteErrorBoundaryLanguage,
  AppRouteErrorBoundaryCopy | null
> = {
  en: null,
  es: SPANISH_COPY,
};

export function resolveAppRouteErrorBoundaryCopy(
  locale: string = detectBrowserLocale()
): AppRouteErrorBoundaryCopy {
  const localizedCopy = LOCALIZED_COPY_BY_LANGUAGE[resolveCopyLanguage(locale)];
  if (localizedCopy) {
    return localizedCopy;
  }

  return Object.fromEntries(
    Object.entries(COPY_BY_KEY).map(([key, value]) => [key, resolveString(value, locale)])
  ) as AppRouteErrorBoundaryCopy;
}
