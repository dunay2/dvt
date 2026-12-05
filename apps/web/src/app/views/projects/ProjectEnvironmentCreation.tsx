/** Create an environment for the inspected project without selecting it. */
import { ProjectEnvironmentIdSchema } from '@dvt/contracts';
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import type { ProjectDescriptor } from '../../services/projectOnboarding/projectOnboardingService';
import { createProjectEnvironment } from '../../services/projectOnboarding/createProjectEnvironment';
import { extractHttpErrorReason } from '../../services/api/classifyHttpError';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

function environmentError(failure: unknown, copy: ProjectManagementCopy): string {
  switch (extractHttpErrorReason(failure)) {
    case 'environment_exists':
      return copy.environmentExists;
    case 'forbidden':
      return copy.profileForbidden;
    default:
      return copy.environmentCreateFailed;
  }
}

type CreationProps = Readonly<{
  project: ProjectDescriptor;
  copy: ProjectManagementCopy;
  onCreated: () => void;
}>;

export function ProjectEnvironmentCreation(props: CreationProps): JSX.Element | null {
  const [open, setOpen] = useState(false);
  if (!props.project.canUpdateProject) return null;
  if (open) {
    return <EnvironmentForm {...props} onClose={() => setOpen(false)} />;
  }
  return (
    <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
      <Plus aria-hidden="true" />
      {props.copy.addEnvironment}
    </Button>
  );
}

function useEnvironmentSubmission({
  project,
  copy,
  onCreated,
  onClose,
}: CreationProps & {
  onClose: () => void;
}) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submission = useRef<AbortController>();
  useEffect(() => () => submission.current?.abort(), []);

  async function submit(environmentId: string): Promise<void> {
    if (submission.current) return;
    const request = new AbortController();
    submission.current = request;
    setBusy(true);
    setError(undefined);
    try {
      await createProjectEnvironment(project, { environmentId }, request.signal);
      if (request.signal.aborted) return;
      onCreated();
      onClose();
    } catch (failure) {
      if (!request.signal.aborted) setError(environmentError(failure, copy));
    } finally {
      submission.current = undefined;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return { busy, error, submit };
}

function EnvironmentForm(props: CreationProps & { onClose: () => void }): JSX.Element {
  const { project, copy, onClose } = props;
  const [name, setName] = useState('');
  const { busy, error, submit } = useEnvironmentSubmission(props);
  const parsed = ProjectEnvironmentIdSchema.safeParse(name);
  const duplicate = parsed.success && project.environmentIds.includes(parsed.data);
  const canSubmit = parsed.success && !duplicate && !busy;
  return (
    <form
      className={styles.environmentForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit) void submit(parsed.data);
      }}
    >
      <label>
        <span>{copy.environmentIdentifier}</span>
        <Input
          name="environmentId"
          autoFocus
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          disabled={busy}
        />
      </label>
      {duplicate && <p role="status">{copy.environmentExists}</p>}
      {error && <p role="alert">{error}</p>}
      <div className={styles.environmentActions}>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onClose}>
          {copy.cancel}
        </Button>
        <Button type="submit" className={styles.primaryAction} size="sm" disabled={!canSubmit}>
          {busy ? copy.saving : copy.addEnvironment}
        </Button>
      </div>
    </form>
  );
}
