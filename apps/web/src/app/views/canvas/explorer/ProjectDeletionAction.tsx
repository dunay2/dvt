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

type Props = Readonly<{
  slot: string;
  title: string;
  description: string;
  blocked?: string | undefined;
  canSubmit: () => boolean;
  onConfirm: () => Promise<boolean>;
}>;

export function ProjectDeletionAction({
  slot,
  title,
  description,
  blocked,
  canSubmit,
  onConfirm,
}: Props): JSX.Element {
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
  return (
    <AlertDialog open={open} onOpenChange={toggle}>
      <AlertDialogTrigger
        className={styles.headerAction}
        data-slot={slot}
        title={blocked ?? title}
        aria-label={blocked ? title + ' · ' + blocked : title}
        disabled={Boolean(blocked)}
      >
        <Trash2 aria-hidden="true" />
      </AlertDialogTrigger>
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
            disabled={pending}
            onClick={() => void submit()}
          >
            {pending ? copy.removing : copy.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
