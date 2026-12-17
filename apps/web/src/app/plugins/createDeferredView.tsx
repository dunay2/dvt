/** Owned concern: load route view modules with visible localized progress and deterministic recovery. */
import { lazy, Suspense, type ComponentType } from 'react';

import { resolveAppBootstrapCopy } from '../bootstrap/appBootstrapCopy';
import { useApplicationLanguageStore } from '../stores/applicationLanguageStore';
import styles from './createDeferredView.module.css';

type DeferredViewModule = Readonly<{ default: ComponentType }>;

export function DeferredViewLoading(): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);

  return (
    <div
      data-slot="plugin-route-module-loading"
      className={styles.loading}
      role="status"
      aria-live="polite"
    >
      {resolveAppBootstrapCopy(language).viewLoading}
    </div>
  );
}

const preparations = new WeakMap<ComponentType, () => Promise<void>>();

export function prepareView(component: ComponentType): Promise<void> | undefined {
  return preparations.get(component)?.();
}

export function createDeferredView(load: () => Promise<DeferredViewModule>): ComponentType {
  let pending: Promise<DeferredViewModule> | undefined;
  let loaded: DeferredViewModule | undefined;
  let failure: { error: unknown } | undefined;
  const LoadedView = lazy(() => {
    // Bootstrap started this import. Keep React's component identity on later navigations.
    preparations.delete(DeferredView);
    return (pending ??= load());
  });

  function DeferredView(): JSX.Element {
    // Surface import failures at the route's own boundary, after admission.
    if (failure) throw failure.error;
    if (loaded) return <loaded.default />;
    return (
      <Suspense fallback={<DeferredViewLoading />}>
        <LoadedView />
      </Suspense>
    );
  }

  preparations.set(DeferredView, async () => {
    try {
      pending ??= load();
      loaded = await pending;
    } catch (error) {
      failure = { error };
    }
  });
  return DeferredView;
}
