import { ProjectEditDialog } from './ProjectEditDialog';
/** Keep the selected project's description draft and its originally observed revision together. */
import { useState } from 'react';
import type { ProjectDescriptor } from '../../services/projectOnboarding/projectOnboardingService';
import { updateProjectDescription } from '../../services/projectOnboarding/updateProjectDescription';
import { Button } from '../../components/ui/button';
import { Textarea } from '../../components/ui/textarea';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

type Props = Readonly<{
  project: ProjectDescriptor;
  copy: ProjectManagementCopy;
  onSaved: () => void;
}>;

function DescriptionEditor({
  project,
  copy,
  onSaved,
  onClose,
}: Props & { onClose: () => void }): JSX.Element {
  const [value, setValue] = useState(project.description ?? '');
  const dirty = value !== (project.description ?? '');
  async function save(): Promise<string | undefined> {
    const result = await updateProjectDescription(project, value);
    if (result === 'saved') onClose();
    onSaved();
    if (result === 'conflict') return copy.profileConflict;
    if (result === 'forbidden') return copy.profileForbidden;
    return undefined;
  }
  return (
    <ProjectEditDialog
      copy={copy}
      title={copy.editDescription}
      context={project.name}
      dirty={dirty}
      onClose={onClose}
      onSave={save}
    >
      <label>
        {copy.description}
        <Textarea
          value={value}
          maxLength={2000}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
    </ProjectEditDialog>
  );
}

export function ProjectDescription({ project, copy, onSaved }: Props): JSX.Element {
  const [opened, setOpened] = useState<ProjectDescriptor>();
  return (
    <section className={styles.artifact}>
      <div className={styles.artifactBar}>
        <h3>{copy.description}</h3>
        {project.canUpdateProject && project.metadataRevision != null && (
          <Button variant="outline" size="sm" onClick={() => setOpened(project)}>
            {copy.editDescription}
          </Button>
        )}
      </div>
      <p className={styles.description}>{project.description || copy.emptyDescription}</p>
      {opened && (
        <DescriptionEditor
          project={opened}
          copy={copy}
          onSaved={onSaved}
          onClose={() => setOpened(undefined)}
        />
      )}
    </section>
  );
}
