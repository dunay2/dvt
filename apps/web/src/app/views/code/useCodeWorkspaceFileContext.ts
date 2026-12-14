/** Owned concern: read one file's accepted dbt context without granting edit authority. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';
import { useCallback, useMemo } from 'react';

import type { DbtProjectFilesAuthorityBinding } from '../../ports/dbtProjectGraph';
import type { FileContent, WorkspaceFileSaveReceipt } from '../../ports/workspace';
import { useDbtProjectGraphQuery } from '../../queries/dbtProjectQueries';
import { projectDbtCodeReconciliationOutcome } from '../canvas/dbtProjectCodeReconciliation';
import type { CodeWorkingTreeReconciliationOutcome } from './codeWorkingTreeSyncModel';

import { codeFileResourceType } from './codeProjectResource';

import { fileProjectContext, matchesBinding, resolveBinding } from './codeFileProjectContext';

async function refreshedProject(
  binding: DbtProjectFilesAuthorityBinding | undefined,
  refetch: ReturnType<typeof useDbtProjectGraphQuery>['refetch']
): Promise<CodeWorkingTreeReconciliationOutcome> {
  if (binding === undefined) throw new Error('File project authority is unavailable.');
  const result = await refetch();
  if (!result.isSuccess || result.data == null) {
    throw result.error ?? new Error('The refreshed dbt project graph is unavailable.');
  }
  const accepted = result.data.authorityBinding;
  if (!matchesBinding(accepted, binding)) {
    throw new Error('The refreshed graph belongs to another file authority.');
  }
  return projectDbtCodeReconciliationOutcome(result.data);
}

function settledCandidate(query: ReturnType<typeof useDbtProjectGraphQuery>) {
  return query.isSuccess && !query.isFetching ? query.data : undefined;
}

export function useCodeWorkspaceFileContext({
  file,
  project,
  allowed,
}: Readonly<{
  file: FileContent | undefined;
  project: DbtProjectGraphProjection | undefined;
  allowed: boolean;
}>) {
  const explicitBinding = project?.authorityBinding;
  const eligible = codeFileResourceType(file) !== undefined;
  const binding = useMemo(
    () => (allowed ? resolveBinding(file, explicitBinding) : undefined),
    [allowed, file, explicitBinding]
  );
  const query = useDbtProjectGraphQuery(project === undefined ? binding : undefined, {
    enabled: eligible,
    revisionToken: file?.contentSha256,
  });
  const refetch = query.refetch;
  const reconcilePersistedFile = useCallback(
    (_receipt: WorkspaceFileSaveReceipt) => refreshedProject(binding, refetch),
    [binding, refetch]
  );
  return {
    ...fileProjectContext({
      eligible,
      allowed,
      file,
      provided: project,
      binding,
      candidate: project ?? settledCandidate(query),
      failed: query.isError,
    }),
    reconcilePersistedFile:
      binding !== undefined && project === undefined ? reconcilePersistedFile : undefined,
  };
}
