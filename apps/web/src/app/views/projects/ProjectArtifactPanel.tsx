/** Browse and edit the active environment's Markdown and file-authoritative dbt settings. */
import { useState } from 'react';
import { FilePlus2, Pencil } from 'lucide-react';
import { Button } from '../../components/ui/button';
import type { FileContent } from '../../ports/workspace';
import {
  useWorkspaceFileContentQuery,
  useWorkspaceFileTreeQuery,
} from '../../queries/workspaceQueries';
import { flattenCodeWorkspaceFiles } from '../code/codeViewFileSelection';
import { ProjectArtifactEditor } from './ProjectArtifactEditor';
import { projectFilesForSection, type ProjectArtifactSection } from './projectArtifactFiles';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

function mayEditFile(section: ProjectArtifactSection, file: FileContent): boolean {
  if (section === 'documentation') return true;
  const authority = file.authoringAuthority;
  return authority?.kind === 'resolved' && authority.binding.authority.kind === 'dbt-project-files';
}

function ArtifactContent({
  path,
  section,
  copy,
  edit,
}: Readonly<{
  path: string;
  section: ProjectArtifactSection;
  copy: ProjectManagementCopy;
  edit: (file: FileContent) => void;
}>): JSX.Element {
  const query = useWorkspaceFileContentQuery(path);
  if (query.isPending) return <p role="status">{copy.loadingRepository}</p>;
  if (query.isError || query.data.path !== path)
    return (
      <p role="alert">
        {copy.unavailableRepository}{' '}
        <Button variant="outline" onClick={() => void query.refetch()}>
          {copy.retry}
        </Button>
      </p>
    );
  const file = query.data;
  return (
    <article className={styles.artifact}>
      <div className={styles.artifactBar}>
        <h3>{file.path}</h3>
        {mayEditFile(section, file) ? (
          <Button size="sm" variant="outline" onClick={() => edit(file)}>
            <Pencil />
            {copy.editFile}
          </Button>
        ) : (
          <span>{copy.configReadOnly}</span>
        )}
      </div>
      <pre>{file.content}</pre>
    </article>
  );
}

function ArtifactToolbar({
  files,
  selected,
  select,
  copy,
  create,
}: Readonly<{
  files: ReturnType<typeof projectFilesForSection>;
  selected?: string;
  select: (path: string) => void;
  copy: ProjectManagementCopy;
  create?: () => void;
}>): JSX.Element {
  return (
    <div className={styles.artifactBar}>
      {files.length > 0 && (
        <label>
          {copy.filePath}
          <select value={selected} onChange={(e) => select(e.target.value)}>
            {files.map((file) => (
              <option key={file.path}>{file.path}</option>
            ))}
          </select>
        </label>
      )}
      {create && (
        <Button size="sm" variant="outline" onClick={create}>
          <FilePlus2 />
          {copy.newDocument}
        </Button>
      )}
    </div>
  );
}

export function ProjectArtifactPanel({
  section,
  copy,
}: Readonly<{ section: ProjectArtifactSection; copy: ProjectManagementCopy }>): JSX.Element {
  const tree = useWorkspaceFileTreeQuery();
  const [choice, select] = useState<string>();
  const [editing, edit] = useState<FileContent | 'new'>();
  if (tree.isPending) return <p role="status">{copy.loadingRepository}</p>;
  if (tree.isError)
    return (
      <p role="alert">
        {copy.unavailableRepository}{' '}
        <Button onClick={() => void tree.refetch()}>{copy.retry}</Button>
      </p>
    );
  const files = projectFilesForSection(flattenCodeWorkspaceFiles(tree.data), section);
  const selected = files.find((file) => file.path === choice) ?? files[0];
  const docs = section === 'documentation';
  const emptyMessage = docs ? copy.emptyDocuments : copy.noConfiguration;
  return (
    <div className={styles.resource}>
      <ArtifactToolbar
        files={files}
        selected={selected?.path}
        select={select}
        copy={copy}
        create={docs ? () => edit('new') : undefined}
      />
      {selected ? (
        <ArtifactContent
          key={selected.path}
          path={selected.path}
          section={section}
          copy={copy}
          edit={edit}
        />
      ) : (
        <p>{emptyMessage}</p>
      )}
      {editing && (
        <ProjectArtifactEditor
          file={editing === 'new' ? undefined : editing}
          copy={copy}
          onClose={() => edit(undefined)}
          onSaved={(path) => {
            select(path);
            edit(undefined);
          }}
        />
      )}
    </div>
  );
}
