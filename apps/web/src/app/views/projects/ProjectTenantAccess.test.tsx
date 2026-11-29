// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withTestQueryClient } from '../../../testing/reactQueryHarness';
import type { ProjectOnboardingCatalog } from '../../services/projectOnboarding/projectOnboardingService';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { ProjectTenantAccess } from './ProjectTenantAccess';

const onCreate = vi.fn();
const catalog: ProjectOnboardingCatalog = {
  tenants: [
    { tenantId: 'north', canCreateProject: false },
    { tenantId: 'south', canCreateProject: true },
  ],
  projects: [
    { tenantId: 'north', projectId: 'sales', name: 'Northern sales', environmentIds: ['dev'] },
    { tenantId: 'south', projectId: 'sales', name: 'Southern sales', environmentIds: ['prod'] },
  ],
  integrityFindings: [],
};

describe('Project tenant access', () => {
  let view: Awaited<ReturnType<typeof withTestQueryClient>>;
  afterEach(async () => {
    await view?.cleanup();
    useApplicationLanguageStore.getState().configureApplicationLanguage('en');
  });

  it('shows grants for the selected tenant when project IDs coincide', async () => {
    useApplicationLanguageStore.getState().configureApplicationLanguage('es');
    view = await withTestQueryClient(
      <ProjectTenantAccess onCreateTenantProject={onCreate} tenantId="north" catalog={catalog} />
    );
    expect(screen.getByText('Sin permiso')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Northern sales')).toBeDefined();
    expect(screen.getByText('dev')).toBeDefined();
    expect(screen.queryByText('Southern sales')).toBeNull();
    await view.render(
      <ProjectTenantAccess onCreateTenantProject={onCreate} tenantId="south" catalog={catalog} />
    );
    const create = screen.getByRole('button', { name: 'Crear proyecto en esta organización' });
    fireEvent.click(create);
    expect(onCreate).toHaveBeenCalledWith('south', create);
    expect(screen.getByText('Southern sales')).toBeDefined();
    expect(screen.queryByText('dev')).toBeNull();
  });

  it('hides stale project rows after tenant access is revoked', async () => {
    useApplicationLanguageStore.getState().configureApplicationLanguage('en');
    view = await withTestQueryClient(
      <ProjectTenantAccess
        onCreateTenantProject={onCreate}
        tenantId="north"
        catalog={{ ...catalog, tenants: [] }}
      />
    );
    expect(screen.getByText('You do not have access to this organization.')).toBeDefined();
    expect(screen.queryByText('Northern sales')).toBeNull();
  });
});
