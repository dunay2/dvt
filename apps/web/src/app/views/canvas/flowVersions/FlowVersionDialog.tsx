/** Keep the three user actions distinct: save, inspect and explicitly replace. */
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../../../components/ui/dialog';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { NativeHistory } from '../modelVersions/NativeHistory';
import { FlowRevisionPreview } from './FlowRevisionPreview';
import { flowVersionCopy, type FlowVersionCopy } from './flowVersionCopy';
import { useReviewFlow } from './useFlowReview';
import {
  useFlowVersion,
  useSaveFlow,
  type FlowDialogProps,
  type SaveIntent,
  type VersionSession,
} from './useFlowVersion';
import styles from './FlowVersion.module.css';

type Body = Readonly<{ session: VersionSession; copy: FlowVersionCopy }>;

export function FlowVersionDialog(props: FlowDialogProps) {
  const session = useFlowVersion(props);
  const copy = flowVersionCopy(useApplicationLanguageStore((s) => s.language));
  const { intent, close } = props;
  const { busy } = session.status;
  const save = intent.kind === 'save';
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent
        closeLabel={copy.close + ' · ' + intent.title}
        className={save ? styles.saveDialog : styles.reviewDialog}
        data-slot="flow-version-dialog"
      >
        <DialogTitle className={styles.title}>
          {save ? copy.save : copy.log} · {intent.title}
        </DialogTitle>
        <DialogDescription>{save ? copy.saveInfo : copy.choose}</DialogDescription>
        <Outcome session={session} copy={copy} />
        {save ? (
          <SaveForm session={session} copy={copy} intent={intent} />
        ) : (
          <Review session={session} copy={copy} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Outcome({ session, copy }: Body) {
  const { message, busy } = session.status;
  if (busy) return <p role="status">{copy.loading}</p>;
  if (message) {
    const success = ['committed', 'saved', 'restored', 'same'].includes(message);
    return <p role={success ? 'status' : 'alert'}>{copy[message]}</p>;
  }
  return session.stale ? <p role="alert">{copy.conflict}</p> : null;
}

function SaveForm({ session, copy, intent }: Body & Readonly<{ intent: SaveIntent }>) {
  const { canCommit, close } = session.props;
  const { status } = session;
  const form = useSaveFlow(session, intent);
  const retry = status.message === 'partial';
  if (form.confirmed && !retry)
    return (
      <Button disabled={status.busy} onClick={close}>
        {copy.close}
      </Button>
    );
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void form.save();
      }}
    >
      {canCommit && <CommitOptions form={form} copy={copy} busy={status.busy} retry={retry} />}
      {form.pending && <p role="status">{copy.pending}</p>}
      <div className={styles.actions}>
        <Button type="button" variant="ghost" disabled={status.busy} onClick={close}>
          {copy.close}
        </Button>
        <Button type="submit" disabled={!form.canSubmit}>
          {retry ? copy.retry : copy.save}
        </Button>
      </div>
    </form>
  );
}

function CommitOptions({
  form,
  copy,
  busy,
  retry,
}: Readonly<{
  form: ReturnType<typeof useSaveFlow>;
  copy: FlowVersionCopy;
  busy: boolean;
  retry: boolean;
}>) {
  return (
    <>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={form.publish}
          disabled={busy || retry}
          onChange={(event) => form.setPublish(event.target.checked)}
        />
        {copy.publish}
      </label>
      {form.publish && (
        <label>
          {copy.message}
          <Input
            maxLength={200}
            value={form.message}
            disabled={busy}
            onChange={(event) => form.setMessage(event.target.value)}
          />
        </label>
      )}
    </>
  );
}

function Review({ session, copy }: Body) {
  const model = useReviewFlow(session);
  const { history, available, review } = model;
  if (session.status.message === 'restored')
    return <Button onClick={session.props.close}>{copy.close}</Button>;
  if (!review)
    return (
      <>
        <NativeHistory version={history} copy={copy} />
        {history.version.isError && <p role="alert">{copy.unavailable}</p>}
        {available === null && <p role="alert">{copy.invalid}</p>}
        <div className={styles.actions}>
          <Button variant="ghost" onClick={session.props.close}>
            {copy.close}
          </Button>
          <Button disabled={!available} onClick={() => available && model.open(available)}>
            {copy.open}
          </Button>
        </div>
      </>
    );
  return (
    <>
      <p>
        {copy.readOnly} · <code>{review.sha.slice(0, 8)}</code>
      </p>
      <FlowRevisionPreview flow={review.flow} copy={copy} />
      <ReviewControls model={model} session={session} copy={copy} />
    </>
  );
}

function ReviewControls({
  model,
  session,
  copy,
}: Body & Readonly<{ model: ReturnType<typeof useReviewFlow> }>) {
  const { confirming, confirm, open, restore } = model;
  const { status, props, writable } = session;
  return (
    <>
      {confirming && <p>{copy.warn}</p>}
      <div className={styles.actions}>
        <Button
          variant="ghost"
          disabled={status.busy}
          onClick={() => {
            confirm(false);
            open(undefined);
          }}
        >
          {copy.back}
        </Button>
        <Button variant="outline" disabled={status.busy} onClick={props.close}>
          {copy.discard}
        </Button>
        {props.command && (
          <Button
            disabled={!writable || status.busy}
            onClick={() => (confirming ? void restore() : confirm(true))}
          >
            {confirming ? copy.confirm : copy.replace}
          </Button>
        )}
      </div>
    </>
  );
}
