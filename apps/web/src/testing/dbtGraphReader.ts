/** Install a projected file grant only in suites exercising the admitted dbt graph. */
import { beforeEach } from 'vitest';
import { DEFAULT_USER_PERMISSIONS, useAuthorizationStore } from '../app/stores/authorizationStore';

export const dbtGraphReader = {
  principalId: 'reader-a',
  principalType: 'user',
  canBrowseFiles: true,
} as const;

export function installDbtGraphReader(): void {
  beforeEach(() => {
    const previous = useAuthorizationStore.getState();
    const { principalId, principalType, canBrowseFiles } = dbtGraphReader;
    useAuthorizationStore.setState({
      principalId,
      principalType,
      userPermissions: { ...DEFAULT_USER_PERMISSIONS, canBrowseFiles },
    });
    return () => useAuthorizationStore.setState(previous);
  });
}
