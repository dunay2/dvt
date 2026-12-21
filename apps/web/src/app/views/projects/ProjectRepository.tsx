/** Inspect the active environment's working files and their scoped Git versions. */
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import {
  useWorkspaceFileContentQuery,
  useWorkspaceFileTreeQuery,
  useWorkspaceQueryContext,
} from '../../queries/workspaceQueries';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CodeFileVersionHistory } from '../code/CodeFileVersionHistory';
import { resolveCodeViewCopy } from '../code/codeViewCopy';
import { flattenCodeWorkspaceFiles } from '../code/codeViewFileSelection';
import { isWorkspaceOperationSqlPath } from '../code/codeWorkspaceFileEditPosture';
import { findProjectConfiguration } from '../code/workspaceDbtProjectConfiguration';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { projectGitTarget } from './dbtProjectGitModel';
import { DbtProjectGitPanel } from './DbtProjectGitPanel';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

type RepositoryProps = Readonly<{ copy: ProjectManagementCopy }>;

function RepositoryReadError({ copy, retry }: RepositoryProps & { retry: () => void }) {
  return (
    <div className={styles.resource}>
      <p role="alert">{copy.unavailableRepository}</p>
      <Button variant="outline" onClick={retry}>
        {copy.retry}
      </Button>
    </div>
  );
}

function RepositoryFile({
  path,
  copy,
  dbtProjectRoot,
}: RepositoryProps & Readonly<{ path: string; dbtProjectRoot: string | undefined }>) {
  const content = useWorkspaceFileContentQuery(path);
  const language = useApplicationLanguageStore((state) => state.language);
  if (content.isPending) return <p role="status">{copy.loadingRepository}</p>;
  if (content.data?.path !== path || content.isError)
    return <RepositoryReadError copy={copy} retry={() => void content.refetch()} />;
  const file = content.data;
  return (
    <>
      <details>
        <summary>{copy.fileContents}</summary>
        <pre>{file.content}</pre>
      </details>
      <CodeFileVersionHistory
        copy={resolveCodeViewCopy(language)}
        path={path}
        dbtProjectRoot={dbtProjectRoot}
        value={file.content}
        language={file.language}
        synchronized={isWorkspaceOperationSqlPath(path) || undefined}
      />
    </>
  );
}

export function ProjectRepository({ copy }: RepositoryProps) {
  const tree = useWorkspaceFileTreeQuery();
  const { layoutKey } = useWorkspaceQueryContext();
  const principal = useAuthorizationStore((s) => s.principalId);
  const canReview = useAuthorizationStore((s) => s.userPermissions.canBrowseFiles);
  if (tree.isPending) return <p role="status">{copy.loadingRepository}</p>;
  if (tree.isError) return <RepositoryReadError copy={copy} retry={() => void tree.refetch()} />;
  return (
    <ProjectFiles
      key={JSON.stringify([layoutKey, principal])}
      canReview={!!(principal && canReview)}
      copy={copy}
      files={flattenCodeWorkspaceFiles(tree.data)}
    />
  );
}

function ProjectFiles({
  files,
  copy,
  canReview,
}: RepositoryProps &
  Readonly<{
    files: ReturnType<typeof flattenCodeWorkspaceFiles>;
    canReview: boolean;
  }>): JSX.Element {
  const [selected, select] = useState<string>();
  const configuration = findProjectConfiguration(files, true);
  const path = files.some((file) => file.path === selected) ? selected : configuration.path;
  const target = projectGitTarget(files, path);
  return (
    <div className={styles.resource}>
      <h3>{copy.repositoryIdentity}</h3>
      <p className={styles.muted}>{copy.repositoryVersionScope}</p>
      {!path && (
        <p>{configuration.count > 1 ? copy.ambiguousConfiguration : copy.noConfiguration}</p>
      )}
      {files.length > 0 && (
        <label>
          {copy.repositoryFile}
          <select value={path ?? ''} onChange={(event) => select(event.target.value)}>
            <option value="" disabled>
              {copy.repositoryFile}
            </option>
            {files.map((file) => (
              <option key={file.path} value={file.path}>
                {file.path}
              </option>
            ))}
          </select>
        </label>
      )}
      {canReview && target && (
        <DbtProjectGitPanel key={'dbt:' + target.configuration} target={target} />
      )}
      {path && (
        <RepositoryFile
          key={'file:' + path}
          path={path}
          copy={copy}
          dbtProjectRoot={target?.projectRoot}
        />
      )}
    </div>
  );
}
