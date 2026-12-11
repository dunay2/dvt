/**
 * Owned concern: start the pre-React bootstrap screen and mount the application.
 * Reason: HTML owns cascade registration; global overrides remain after App
 * so vendor styling keeps its existing priority.
 */
import {
  setBootstrapStepStatus,
  startBootstrapScreen,
} from './app/bootstrap/appBootstrapScreen.ts';

startBootstrapScreen();
void import('./mountRaven.tsx')
  .then(({ mountRaven }) => mountRaven())
  .catch((error: unknown) => {
    setBootstrapStepStatus({
      step: 'hydrate',
      status: 'error',
      ...(error instanceof Error ? { detail: error.message } : {}),
    });
  });
