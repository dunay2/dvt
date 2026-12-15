/** Present a complete Canvas proposal and confirm it through the existing single save port. */
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasProposalFeedback } from './CanvasProposalFeedback';
import type { SqlWorksheetConversionProps } from './sqlWorksheet.types';
import { useWorksheetCanvasModel } from './useWorksheetCanvasModel';
import { WorksheetCanvasModelSaved } from './WorksheetCanvasModelSaved';
import { worksheetCanvasModelMessages } from './worksheetCanvasModelMessages';
import styles from './SqlWorksheetConversion.module.css';

type Language = keyof typeof worksheetCanvasModelMessages;
type Copy = (typeof worksheetCanvasModelMessages)[Language];
type ModelState = ReturnType<typeof useWorksheetCanvasModel>;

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

type WorksheetCanvasModelFormProps = SqlWorksheetConversionProps &
  Readonly<{
    name: string;
    onNameChange: (name: string) => void;
    onBusyChange?: (busy: boolean) => void;
    onUseDbt?: () => void;
    onKeepSql: () => void;
  }>;

function CanvasPendingModelForm({
  props,
  state,
  language,
}: Readonly<{ props: WorksheetCanvasModelFormProps; state: ModelState; language: Language }>) {
  const copy = worksheetCanvasModelMessages[language];
  const nameLocked = state.receipt?.kind === 'unknown';
  const action = state.needsRefresh ? copy.refresh : copy.prepare;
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
        {state.phase === 'proposing' ? copy.busy : action}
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

export function WorksheetCanvasModelForm(props: WorksheetCanvasModelFormProps) {
  const language = useApplicationLanguageStore((state) => state.language);
  const state = useWorksheetCanvasModel(props, props.name, props.onBusyChange);
  if (state.receipt?.kind === 'saved' && state.prepared != null)
    return (
      <WorksheetCanvasModelSaved
        proposal={state.prepared}
        copy={worksheetCanvasModelMessages[language]}
        onKeepSql={props.onKeepSql}
      />
    );
  return <CanvasPendingModelForm props={props} state={state} language={language} />;
}
