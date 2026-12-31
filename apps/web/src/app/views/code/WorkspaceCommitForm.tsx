/** Submit a single-line message for one explicitly reviewed workspace version. */
import { GitCommitHorizontal } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import type { CodeViewCopy } from './codeViewCopy';
import styles from './CodeFileVersionHistory.module.css';

export function WorkspaceCommitForm({
  copy,
  enabled,
  pending,
  onCommit,
}: Readonly<{
  copy: Pick<CodeViewCopy, 'versionMessage' | 'versionSave' | 'versionSaving'>;
  enabled: boolean;
  pending: boolean;
  onCommit: (message: string, confirmed: () => void) => void;
}>): JSX.Element {
  const [message, setMessage] = useState('');
  const canSubmit = enabled && !pending;
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (canSubmit) onCommit(message.trim(), () => setMessage(''));
  }
  return (
    <form className={styles.commitForm} onSubmit={submit}>
      <label className={styles.messageField}>
        {copy.versionMessage}
        <Input
          value={message}
          maxLength={200}
          disabled={!canSubmit}
          onChange={(event) => setMessage(event.target.value)}
        />
      </label>
      <Button type="submit" size="sm" disabled={!canSubmit}>
        <GitCommitHorizontal aria-hidden="true" />
        {pending ? copy.versionSaving : copy.versionSave}
      </Button>
    </form>
  );
}
