import { DocumentForeground } from '../components/shell/workbenchContext';
import { useContext, useEffect, type ReactNode } from 'react';

import {
  publishRouteBootstrapPresentation,
  resetRouteBootstrapPresentation,
} from './routeBootstrapRegistry';
import {
  getStaticRouteSettledPresentation,
  type RouteBootstrapRegistration,
} from './routeBootstrapRegistration';

type StaticRouteBootstrapBoundaryProps = {
  registration: RouteBootstrapRegistration | null;
  children: ReactNode;
};

export default function StaticRouteBootstrapBoundary({
  registration,
  children,
}: StaticRouteBootstrapBoundaryProps) {
  const foreground = useContext(DocumentForeground);
  useEffect(() => {
    if (!foreground || !registration) {
      return;
    }

    const settledPresentation = getStaticRouteSettledPresentation(registration);
    if (!settledPresentation) {
      return;
    }

    publishRouteBootstrapPresentation(registration, settledPresentation);

    return () => {
      resetRouteBootstrapPresentation(registration);
    };
  }, [foreground, registration]);

  return <>{children}</>;
}
