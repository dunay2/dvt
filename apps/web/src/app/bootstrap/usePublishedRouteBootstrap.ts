import { DocumentForeground } from '../components/shell/workbenchContext';
import { useContext, useEffect } from 'react';

import {
  publishRouteBootstrapPresentation,
  resetRouteBootstrapPresentation,
} from './routeBootstrapRegistry';
import type { RouteBootstrapPresentation } from './routeBootstrapContract';
import { detectBrowserLocale } from '../browserLocale';
import { RouteBootstrapRegistrationNotFoundError } from './routeBootstrapErrors';
import { useActiveRouteBootstrapRegistration } from './useActiveRouteBootstrapRegistration';

function isTestRuntime(): boolean {
  return Boolean(import.meta.env?.MODE === 'test' || import.meta.env?.VITEST);
}

function usePublicationEnabled(enabled = true): boolean {
  return useContext(DocumentForeground) && enabled;
}

function usePublicationRegistration(routeId: string, enabled: boolean) {
  const allowMissingDataRouterContext = isTestRuntime() || !enabled;
  const locale = detectBrowserLocale();
  const registration = useActiveRouteBootstrapRegistration(enabled ? routeId : undefined, {
    allowMissingDataRouterContext,
    locale,
  });
  return { registration, allowMissingDataRouterContext, locale };
}

export function usePublishedRouteBootstrap(
  routeId: string,
  presentation: RouteBootstrapPresentation,
  options: Readonly<{ enabled?: boolean }> = {}
): void {
  const enabled = usePublicationEnabled(options.enabled);
  const { registration, allowMissingDataRouterContext, locale } = usePublicationRegistration(
    routeId,
    enabled
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }

    if (!registration && !allowMissingDataRouterContext) {
      throw new RouteBootstrapRegistrationNotFoundError(routeId, { locale });
    }

    if (registration?.routeBootstrap.mode !== 'published') {
      return;
    }

    publishRouteBootstrapPresentation(registration, presentation);
  }, [
    allowMissingDataRouterContext,
    presentation.detail,
    presentation.status,
    registration,
    routeId,
    locale,
    enabled,
  ]);

  usePublicationCleanup(enabled ? registration : null);
}

function usePublicationCleanup(
  registration: ReturnType<typeof useActiveRouteBootstrapRegistration>
): void {
  useEffect(() => {
    if (registration?.routeBootstrap.mode !== 'published') return;
    return () => resetRouteBootstrapPresentation(registration);
  }, [registration]);
}
