/** One keyboard-accessible revision list for all native documents. */
import { Button } from '../../../components/ui/button';
import type { VersionCopy } from './modelVersionCopy';
import type { NativeHistoryState } from './useNativeVersions';
import styles from './ModelVersions.module.css';

export function NativeHistory({
  version,
  copy,
}: Readonly<{ version: NativeHistoryState; copy: VersionCopy }>) {
  const { pages, revision, setSelected } = version;
  const entries = pages.data?.pages.flat() ?? [];
  return (
    <div className={styles.history}>
      <strong>{copy.history}</strong>
      {pages.isPending && <p>{copy.loading}</p>}
      {pages.isSuccess && !entries.length && <p>{copy.empty}</p>}
      {pages.isError && <p role="alert">{copy.unavailable}</p>}
      {entries.map((item) => (
        <button
          type="button"
          key={item.commitSha}
          aria-pressed={revision === item.commitSha}
          onClick={() => setSelected(item.commitSha)}
        >
          <strong>{item.subject}</strong>
          <small>
            {item.shortSha} · {item.authorName} · {new Date(item.authoredAt).toLocaleString()}
          </small>
        </button>
      ))}
      {pages.hasNextPage && (
        <Button
          variant="ghost"
          disabled={pages.isFetching}
          onClick={() => void pages.fetchNextPage()}
        >
          {copy.more}
        </Button>
      )}
    </div>
  );
}
