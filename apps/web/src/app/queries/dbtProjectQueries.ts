/** Bind a dbt graph read to one admitted reader, workspace and file authority. */
import { useQuery } from '@tanstack/react-query';

import type { DbtProjectFilesAuthorityBinding } from '../ports/dbtProjectGraph';
import type { WorkspaceScope } from '../ports/sessionContext';
import { useDbtProjectGraphQueryPort } from '../services/AppServicesContext';
import { useDbtGraphAccess } from './dbtGraphAccess';
import { hasDbtProjectQueryContext, queryKeys } from './queryKeys';

type GraphIdentity = Readonly<{
  key: ReturnType<typeof queryKeys.workspace.dbtProjectGraph>;
  read?: Readonly<{ scope: WorkspaceScope; binding: DbtProjectFilesAuthorityBinding }>;
}>;

function graphIdentity(
  { scope, reader }: ReturnType<typeof useDbtGraphAccess>,
  binding: DbtProjectFilesAuthorityBinding | undefined,
  revisionToken?: string
): GraphIdentity {
  const identity = {
    ...(scope ?? { tenantId: '', projectId: '', environmentId: '', targetAdapter: undefined }),
    reader,
    canvasId: binding?.canvasId,
    projectRoot: binding?.authority.projectRoot,
    revisionToken,
  };
  const key = queryKeys.workspace.dbtProjectGraph(identity);
  if (!scope || !binding) return { key };
  return hasDbtProjectQueryContext(identity) ? { key, read: { scope, binding } } : { key };
}

export function useDbtProjectGraphQuery(
  authorityBinding: DbtProjectFilesAuthorityBinding | undefined,
  options: Readonly<{ enabled?: boolean; revisionToken?: string }> = {}
) {
  const port = useDbtProjectGraphQueryPort();
  const access = useDbtGraphAccess();
  const { key, read } = graphIdentity(access, authorityBinding, options.revisionToken);
  return useQuery({
    enabled: read !== undefined && options.enabled !== false,
    retry: false,
    queryKey: key,
    queryFn: async function loadAcceptedProjectGraph({ signal }) {
      if (!read) {
        throw new Error('ProjectDbtGraphFromFiles requires an accepted file authority binding.');
      }
      access.assertCurrent(signal);
      try {
        return await port.getProjectGraph(read.binding, { scope: read.scope, signal });
      } finally {
        access.assertCurrent(signal);
      }
    },
    staleTime: options.revisionToken === undefined ? 15_000 : 0,
  });
}
