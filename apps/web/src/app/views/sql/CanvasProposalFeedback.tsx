/** Present the guarded save rejection or localized compiler diagnostics. */
import { Button } from '../../components/ui/button';
import { CanvasModelSqlMessages } from '../canvas/model-sql/CanvasModelSqlMessages';
import { resolveModelSqlCopy } from '../canvas/model-sql/modelSqlCopy';
import type { useWorksheetCanvasModel } from './useWorksheetCanvasModel';
import { worksheetCanvasModelMessages } from './worksheetCanvasModelMessages';

type Language = keyof typeof worksheetCanvasModelMessages;
type Copy = (typeof worksheetCanvasModelMessages)[Language];
type ModelState = ReturnType<typeof useWorksheetCanvasModel>;

function CanvasModelReceipt({
  receipt,
  copy,
}: Readonly<{ receipt: NonNullable<ModelState['receipt']>; copy: Copy }>) {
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

export function CanvasProposalFeedback({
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
      {state.error === 'invalid' && !onUseDbt ? <p role="status">{copy.dbtRequirement}</p> : null}
      {state.error === 'invalid' && onUseDbt ? (
        <Button type="button" variant="outline" onClick={onUseDbt}>
          {copy.useDbt}
        </Button>
      ) : null}
    </>
  );
}
