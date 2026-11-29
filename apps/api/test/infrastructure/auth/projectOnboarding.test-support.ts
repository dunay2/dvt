import type { PrincipalGrantSnapshot } from '../../../src/application/ports/principalGrantRepository.js';

export const GRANTS: PrincipalGrantSnapshot = {
  principal: { principalId: 'user-1', principalType: 'user' },
  suspended: false,
  tenantAccess: [
    {
      tenantId: 'tenant-a',
      allowedActions: ['project:create'],
      projectAccess: [],
    },
  ],
};

export const CREATE_COMMAND = {
  principal: GRANTS.principal,
  tenantId: 'tenant-a',
  name: 'Analytics',
  idempotencyKey: 'request-1',
  defaultEnvironmentId: 'dev',
  creatorProjectActions: [
    'project:update',
    'workspace:graph-draft:view',
    'workspace:graph-draft:save',
  ],
  creatorWorkspaceActions: ['workspace:graph-draft:view', 'workspace:graph-draft:save'],
};
