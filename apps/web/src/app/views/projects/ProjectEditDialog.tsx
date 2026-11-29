/** Protect an explicit project save and retain the form after conflicts or denied writes. */
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '../../components/ui/dialog';
import { CodeWorkingTreeNavigationGuard } from '../code/CodeWorkingTreeNavigationGuard';
import type { ProjectManagementCopy } from './projectManagementCopy';
import styles from './ProjectsView.module.css';

const keepDraft = async () => false;

export function ProjectEditDialog({
  copy,
  title,
  context,
  dirty,
  valid = true,
  onClose,
  onSave,
  children,
}: Readonly<{
  copy: ProjectManagementCopy;
  title: string;
  context: string;
  dirty: boolean;
  valid?: boolean;
  onClose: () => void;
  onSave: () => Promise<string | undefined>;
  children: ReactNode;
}>): JSX.Element {
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  async function save(): Promise<void> {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      setError(await onSave());
    } catch {
      setError(copy.saveFailed);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  const protectedDraft = dirty || saving;
  function closeDialog(open: boolean): void {
    if (open || protectedDraft) return;
    onClose();
  }
  return (
    <Dialog open onOpenChange={closeDialog}>
      <DialogContent className={styles.editDialog} closeLabel={copy.close}>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{context}</DialogDescription>
        <CodeWorkingTreeNavigationGuard blocked={protectedDraft} flush={keepDraft} />
        <form
          className={styles.editForm}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset className={styles.editFields} disabled={saving}>
            {children}
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              {dirty ? copy.discard : copy.close}
            </Button>
            <Button type="submit" disabled={saving || !(dirty && valid)}>
              {saving ? copy.saving : copy.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
