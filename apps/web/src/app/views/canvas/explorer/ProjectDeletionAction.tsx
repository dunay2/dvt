/** Collect deliberate, single-use consent for an identified project object. */
import { Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogTrigger,
} from '../../../components/ui/alert-dialog';
import { Button } from '../../../components/ui/button';
import { useProjectDeletionCopy } from './projectDeletionCopy';
import styles from './CanvasExplorer.module.css';

type Submission<T> = Readonly<{ ownerId: string; details: T }>;
type Offer<T> = Submission<T> & Readonly<{ execute: (value: T) => Promise<boolean> }>;

/** Retain the identity and description while saving. Only the current offer can initiate a request. */
export function useDeletionSubmission<T>(
  scopeKey: string | null | undefined,
  live: Offer<T> | undefined
) {
  const [submitted, setSubmitted] = useState<(Submission<T> & { scopeKey: string }) | null>(null);
  async function submit(): Promise<boolean> {
    if (!scopeKey || !live) return false;
    if (submitted) return false;
    setSubmitted({ scopeKey, details: live.details, ownerId: live.ownerId });
    try {
      return await live.execute(live.details);
    } finally {
      setSubmitted(null);
    }
  }
  const offer = submitted && submitted.scopeKey === scopeKey ? submitted : live;
  return { offer, submit };
}

type Props = Readonly<{
  slot: string;
  title: string;
  description: string;
  blocked?: string | undefined;
  canSubmit: () => boolean;
  onConfirm: () => Promise<boolean>;
}>;

function useDeletionDialog({
  canSubmit,
  onConfirm,
  blocked,
}: Pick<Props, 'canSubmit' | 'onConfirm' | 'blocked'>) {
  const copy = useProjectDeletionCopy();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  function toggle(value: boolean): void {
    if (submitting.current) return;
    setError(null);
    setOpen(value);
  }
  async function submit(): Promise<void> {
    if (submitting.current || blocked) return;
    if (!canSubmit()) {
      setError(copy.pending);
      return;
    }
    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      if (await onConfirm()) setOpen(false);
      else setError(copy.failed);
    } catch {
      setError(copy.failed);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  return { open, pending, toggle, error, submit };
}

export function ProjectDeletionAction({
  slot,
  title,
  description,
  blocked,
  ...intent
}: Props): JSX.Element {
  const { open, pending, toggle, error, submit } = useDeletionDialog({ ...intent, blocked });
  return (
    <AlertDialog open={open} onOpenChange={toggle}>
      <AlertDialogTrigger
        className={styles.headerAction}
        data-slot={slot}
        title={blocked ?? title}
        aria-label={blocked ? title + ' · ' + blocked : title}
        disabled={pending || Boolean(blocked)}
      >
        <Trash2 aria-hidden="true" />
      </AlertDialogTrigger>
      <ProjectDeletionPrompt
        title={title}
        description={description}
        pending={pending}
        error={error}
        submit={submit}
      />
    </AlertDialog>
  );
}

type Prompt = Pick<Props, 'title' | 'description'> &
  Readonly<{
    pending: boolean;
    error: string | null;
    submit: () => Promise<void>;
    blocked?: boolean;
  }>;
export function ProjectDeletionPrompt({
  title,
  description,
  pending,
  error,
  submit,
  blocked,
}: Prompt): JSX.Element {
  const copy = useProjectDeletionCopy();
  return (
    <AlertDialogContent className="max-w-md break-words">
      <AlertDialogTitle>{title}</AlertDialogTitle>
      <AlertDialogDescription>{description}</AlertDialogDescription>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel data-slot="cancel-deletion" disabled={pending}>
          {copy.cancel}
        </AlertDialogCancel>
        <Button
          data-slot="confirm-deletion"
          type="button"
          variant="destructive"
          disabled={pending || blocked}
          onClick={() => void submit()}
        >
          {pending ? copy.removing : copy.confirm}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
