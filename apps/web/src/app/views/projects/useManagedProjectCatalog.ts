/** Read the project catalog for the lifetime of the protected Projects screen. */
import { useEffect, useState } from 'react';
import type {
  ProjectOnboardingCatalog,
  ProjectOnboardingService,
} from '../../services/projectOnboarding/projectOnboardingService';

type CatalogState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly data: ProjectOnboardingCatalog };

export function useManagedProjectCatalog(service: ProjectOnboardingService, version: number) {
  const [state, setState] = useState<CatalogState>({ status: 'loading' });
  useEffect(() => {
    let current = true;
    setState((previous) => (previous.status === 'failed' ? { status: 'loading' } : previous));
    async function load(): Promise<void> {
      if (!current) return;
      try {
        const data = await service.listProjects();
        if (current) setState({ status: 'ready', data });
      } catch {
        if (current) setState({ status: 'failed' });
      }
    }
    void Promise.resolve().then(load);
    return () => {
      current = false;
    };
  }, [service, version]);
  return state;
}
