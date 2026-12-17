/** Keep the abbreviated list label and its clipboard action bound to the same Run ID. */
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import type { RunStatesCopy } from './runStatesCopy';
import type { runListOrigin } from './runListOrigin';
import styles from './RunOperationalTable.module.css';

export function RunTableIdentity({
  runId,
  heading,
  origin,
  copy,
}: Readonly<{
  runId: string;
  heading?: string;
  origin?: ReturnType<typeof runListOrigin>;
  copy: Pick<RunStatesCopy, 'copyRunId' | 'runIdCopied' | 'runIdCopyFailed'>;
}>): JSX.Element {
  const [feedback, setFeedback] = useState<'copied' | 'failed' | null>(null);
  const Icon = feedback === 'copied' ? Check : Copy;
  async function copyId(): Promise<void> {
    setFeedback(null);
    try {
      await navigator.clipboard.writeText(runId);
      setFeedback('copied');
    } catch {
      setFeedback('failed');
    }
  }
  return (
    <div className={styles.runReference} data-slot="run-identity">
      {heading ? (
        <h1 className="min-w-0 truncate text-sm font-semibold" title={heading}>
          {heading}
        </h1>
      ) : (
        <Link
          state={origin}
          className={styles.runLink}
          to={`/runs/${encodeURIComponent(runId)}`}
          title={runId}
        >
          {runId}
        </Link>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={styles.copyId}
        aria-label={copy.copyRunId}
        title={copy.copyRunId}
        onClick={() => void copyId()}
      >
        <Icon aria-hidden="true" />
      </Button>
      {feedback === 'copied' ? (
        <span className="sr-only" role="status">
          {copy.runIdCopied}
        </span>
      ) : null}
      {feedback === 'failed' ? <span role="alert">{copy.runIdCopyFailed}</span> : null}
    </div>
  );
}
