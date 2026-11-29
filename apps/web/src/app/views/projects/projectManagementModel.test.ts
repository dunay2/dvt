import { describe, expect, it } from 'vitest';
import {
  filterManagedProjects,
  projectEnvironments,
  projectIdentityKey,
} from './projectManagementModel';

const inventory = {
  tenantId: 'north',
  projectId: 'inventory',
  name: 'Inventory',
  environmentIds: ['dev', 'prod'],
};

describe('Projects management catalog projection', () => {
  it('accepts only catalog environments granted to the exact tenant and project', () => {
    const granted = { tenantId: 'north', projectId: 'inventory', environmentId: 'dev' };
    expect(
      projectEnvironments(inventory, [
        { ...granted, tenantId: 'south', environmentId: 'prod' },
        { ...granted, projectId: 'other', environmentId: 'prod' },
        { ...granted, environmentId: 'test' },
        granted,
      ])
    ).toEqual([granted]);
  });

  it('filters recent identities against the current catalog without borrowing another tenant row', () => {
    const other = { ...inventory, tenantId: 'south' };
    expect(
      filterManagedProjects({
        projects: [inventory],
        query: 'Inventory',
        recent: [projectIdentityKey(other)],
      })
    ).toEqual([]);
    expect(
      filterManagedProjects({
        projects: [inventory, other],
        query: 'south',
        recent: [projectIdentityKey(inventory), projectIdentityKey(other)],
      })
    ).toEqual([other]);
  });
});
