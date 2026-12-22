/** Keep the project copy and opening a historical revision explicit. */
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../../components/ui/dialog';
import { AlertDialog } from '../../../components/ui/alert-dialog';
import { ProjectDeletionPrompt } from '../explorer/ProjectDeletionAction';
import { Input } from '../../../components/ui/input';
import { Button } from '../../../components/ui/button';
import { useWorkspaceFileVersionQueries } from '../../../queries/workspaceQueries';
import type { FlowViews } from './useFlowViews';
import { flowViewName, flowViewPath } from '@dvt/contracts';
import type { ViewCopy } from './flowViewCopy';
import styles from './FlowViewExplorer.module.css';

type Props = Readonly<{ views: FlowViews; copy: ViewCopy }>;

export function FlowViewDialogs({ views, copy }: Props) {
  const { dialog, display, message } = views;
  if (!dialog) return null;
  if (dialog.kind === 'remove') return <RemoveView views={views} copy={copy} path={dialog.path} />;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) display();
      }}
    >
      <DialogContent>
        {dialog.kind === 'save' ? (
          <SaveView views={views} copy={copy} />
        ) : (
          <Versions path={dialog.path} views={views} copy={copy} />
        )}
        {message && <p role="alert">{copy[message]}</p>}
      </DialogContent>
    </Dialog>
  );
}

function RemoveView({ views, copy, path }: Props & Readonly<{ path: string }>) {
  const { message } = views;
  const error = message === 'conflict' ? copy.changed : message ? copy[message] : null;
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) views.display();
      }}
    >
      <ProjectDeletionPrompt
        title={copy.remove + ' · ' + flowViewName(path)}
        description={copy.removeDetail}
        pending={views.busy}
        submit={views.remove}
        error={error}
        blocked={message === 'conflict' || message === 'forbidden'}
      />
    </AlertDialog>
  );
}

function SaveView({ views, copy }: Props) {
  const base = views.selected?.digest ? views.selected.path : '';
  const [name, setName] = useState(flowViewName(base) ?? '');
  const [git, setGit] = useState(true);
  const [message, setMessage] = useState('');
  const path = flowViewPath(name);
  return (
    <>
      <DialogTitle>{copy.save}</DialogTitle>
      <DialogDescription>{copy.detail}</DialogDescription>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (path) void views.save({ path, git, message });
        }}
      >
        <label>
          {copy.name}
          <Input required value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        {name && !path && <small role="alert">{copy.invalid}</small>}
        <label>
          <input type="checkbox" checked={git} onChange={(event) => setGit(event.target.checked)} />{' '}
          {copy.git}
        </label>
        {git && (
          <label>
            {copy.message}
            <Input
              value={message}
              maxLength={200}
              onChange={(event) => setMessage(event.target.value)}
            />
          </label>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={views.busy}
            onClick={() => views.display()}
          >
            {copy.cancel}
          </Button>
          <Button type="submit" disabled={!path || views.busy}>
            {path === base ? copy.update : copy.save}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

function Versions({ views, copy, path }: Props & Readonly<{ path: string }>) {
  const [revision, setRevision] = useState<string>();
  const { pages, version } = useWorkspaceFileVersionQueries(path, revision);
  const entries = pages.data?.pages.flat() ?? [];
  const selected = version.data;
  return (
    <>
      <DialogTitle>{copy.history}</DialogTitle>
      <DialogDescription>{flowViewName(path)}</DialogDescription>
      <div className={styles.versions}>
        {entries.map((item) => (
          <button
            type="button"
            key={item.commitSha}
            aria-pressed={revision === item.commitSha}
            onClick={() => setRevision(item.commitSha)}
          >
            <strong>{item.subject}</strong>
            <small>
              {item.shortSha} · {item.authorName} · {new Date(item.authoredAt).toLocaleString()}
            </small>
          </button>
        ))}
        {pages.hasNextPage && (
          <Button
            disabled={pages.isFetching}
            variant="ghost"
            onClick={() => void pages.fetchNextPage()}
          >
            {copy.more}
          </Button>
        )}
      </div>
      {pages.isSuccess && !entries.length && <p>{copy.noHistory}</p>}
      {(pages.isError || version.isError) && <p role="alert">{copy.unavailable}</p>}
      <DialogFooter>
        <Button variant="ghost" disabled={views.busy} onClick={() => views.display()}>
          {copy.cancel}
        </Button>
        <Button disabled={!selected || views.busy} onClick={() => void views.open(path, selected)}>
          {copy.open}
        </Button>
      </DialogFooter>
    </>
  );
}
