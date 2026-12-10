/** Present a complete Canvas proposal and confirm it through the existing single save port. */
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasModelSqlMessages } from '../canvas/model-sql/CanvasModelSqlMessages';
import { resolveModelSqlCopy } from '../canvas/model-sql/modelSqlCopy';
import type { SqlWorksheetConversionProps } from './sqlWorksheet.types';
import { useWorksheetCanvasModel } from './useWorksheetCanvasModel';
import { worksheetCanvasModelMessages } from './worksheetCanvasModelMessages';
import styles from './SqlWorksheetConversion.module.css';

type Language = keyof typeof worksheetCanvasModelMessages;
type Copy = (typeof worksheetCanvasModelMessages)[Language];
type ModelState = ReturnType<typeof useWorksheetCanvasModel>;

function CanvasModelReceipt({
  receipt,
  copy,
}: Readonly<{ receipt: NonNullable<ModelState['receipt']>; copy: Copy }>) {
  if (receipt.kind === 'saved')
    return (
      <p role="status">
        {copy.created}: <strong>{receipt.name}</strong>
      </p>
    );
  const message =
    receipt.kind === 'unknown'
      ? copy.unknown
      : receipt.kind === 'conflict' || receipt.kind === 'idempotency_mismatch'
        ? copy.conflict
        : receipt.kind === 'denied'
          ? copy.denied
          : receipt.kind === 'authoring_authority_conflict'
            ? copy.authority
            : copy.unsupported;
  return <p role="alert">{message}</p>;
}

function CanvasProposalConfirmation({ state, copy }: Readonly<{ state: ModelState; copy: Copy }>) {
  if (!state.prepared) return null;
  return (
    <section aria-label={copy.columns}>
      <p>
        {copy.confirmation} <strong>{state.prepared.name}</strong>
      </p>
      <ul>
        {state.prepared.columns.map((column) => (
          <li key={column.id}>
            <code>{column.name}</code>
            {column.dataType == null ? '' : ` · ${column.dataType}`}
          </li>
        ))}
      </ul>
      <Button
        type="button"
        disabled={state.busy || !state.canConfirm}
        onClick={() => {
          void state.confirm();
        }}
      >
        {state.phase === 'saving'
          ? copy.busy
          : state.receipt?.kind === 'unknown'
            ? copy.retry
            : copy.confirm}
      </Button>
    </section>
  );
}

function CanvasProposalFeedback({
  state,
  language,
  sql,
  onUseDbt,
}: Readonly<{ state: ModelState; language: Language; sql: string; onUseDbt?: () => void }>) {
  const copy = worksheetCanvasModelMessages[language];
  if (state.receipt) return <CanvasModelReceipt receipt={state.receipt} copy={copy} />;
  if (state.error == null) return null;
  return (
    <>
      {state.diagnostics.length > 0 ? (
        <CanvasModelSqlMessages
          failure={null}
          failureDetails={null}
          problem={null}
          pending={state.phase}
          hasContext
          diagnostics={state.diagnostics}
          sql={sql}
          copy={resolveModelSqlCopy(language)}
        />
      ) : (
        <p role="alert">{copy[state.error]}</p>
      )}
      {state.error === 'invalid' && onUseDbt ? (
        <Button type="button" variant="outline" onClick={onUseDbt}>
          {copy.useDbt}
        </Button>
      ) : null}
    </>
  );
}

function CanvasDestinationNotice({
  props,
  copy,
}: Readonly<{ props: SqlWorksheetConversionProps; copy: Copy }>) {
  if (props.connection?.type === 'postgres' && props.record != null) {
    return (
      <p>
        {props.record.draft.canvas.title} / {props.scope.environmentId}
      </p>
    );
  }
  return <p role="status">{copy.context}</p>;
}

export function WorksheetCanvasModelForm(
  props: SqlWorksheetConversionProps &
    Readonly<{
      name: string;
      onNameChange: (name: string) => void;
      onBusyChange?: (busy: boolean) => void;
      onUseDbt?: () => void;
    }>
) {
  const language = useApplicationLanguageStore((state) => state.language),
    copy = worksheetCanvasModelMessages[language];
  const state = useWorksheetCanvasModel(props, props.name, props.onBusyChange);
  const nameLocked = state.receipt?.kind === 'saved' || state.receipt?.kind === 'unknown';
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void state.prepare();
      }}
    >
      <label className={styles.field}>
        {copy.name}
        <Input
          required
          value={nameLocked ? state.receipt?.name : props.name}
          disabled={state.busy || nameLocked}
          onChange={(event) => props.onNameChange(event.currentTarget.value)}
        />
      </label>
      <CanvasDestinationNotice props={props} copy={copy} />
      <Button type="submit" disabled={state.busy || !state.canPrepare}>
        {state.phase === 'proposing' ? copy.busy : copy.prepare}
      </Button>
      <CanvasProposalConfirmation state={state} copy={copy} />
      <CanvasProposalFeedback
        state={state}
        language={language}
        sql={props.sql}
        onUseDbt={props.onUseDbt}
      />
    </form>
  );
}
