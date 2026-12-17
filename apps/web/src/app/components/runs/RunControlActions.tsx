import { CircleStop, LoaderCircle, RotateCcw } from 'lucide-react';

import type { RunControlActionAvailability, RunControlAvailability } from '../../ports/runs';
import type {
  RunControlCommandFailure,
  RunControlCommandOutcome,
  RunControlCommandRequest,
} from '../../services/runs/runControlCommandModel';
import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { resolveRunControlCopy } from './runControlCopy';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';

type RunControlActionsProps = Readonly<{
  runId: string;
  availability: RunControlAvailability | undefined;
  activity: RunControlCommandRequest | null;
  outcome: RunControlCommandOutcome | null;
  failure: RunControlCommandFailure | null;
  onCancel: () => void;
  onRecover: () => void;
  compact?: boolean;
  locale?: string;
}>;

function describeOutcome(outcome: RunControlCommandOutcome, locale?: string): string {
  const copy = resolveRunControlCopy(locale);
  if (outcome.action === 'recover') {
    return copy.recoveryStarted(outcome.receipt.recoveryRunId);
  }

  switch (outcome.receipt.disposition) {
    case 'already_requested':
      return copy.cancellationAlreadyRequested;
    case 'already_cancelled':
      return copy.cancellationAlreadyCompleted;
    case 'requested':
      return copy.cancellationRequested;
  }
}

function presentRunControlReceipt(
  runId: string,
  { activity, outcome, failure }: Pick<RunControlActionsProps, 'activity' | 'outcome' | 'failure'>
) {
  return {
    activeForRun: activity?.runId === runId ? activity : null,
    outcomeForRun: outcome?.runId === runId ? outcome : null,
    failureForRun: failure?.runId === runId ? failure : null,
  };
}

const actionPresentation = {
  cancel: { variant: 'destructive', Icon: CircleStop },
  recover: { variant: 'outline', Icon: RotateCcw },
} as const;

function RunControlActionButton({
  action,
  availability,
  activeAction,
  compact,
  copy,
  pending,
  onClick,
}: Readonly<{
  action: keyof typeof actionPresentation;
  availability: RunControlActionAvailability;
  activeAction?: keyof typeof actionPresentation;
  compact: boolean;
  copy: ReturnType<typeof resolveRunControlCopy>;
  pending: boolean;
  onClick: () => void;
}>): JSX.Element | null {
  if (
    !compact &&
    action === 'cancel' &&
    !availability.available &&
    availability.reason === 'run_terminal'
  )
    return null;
  const { Icon, variant } = actionPresentation[action];
  const label = copy[action];
  const description = availability.available ? label : copy.unavailableReason[availability.reason];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span data-available={availability.available}>
          <Button
            type="button"
            variant={variant}
            size={compact ? 'icon' : 'sm'}
            data-slot={`run-${action}-action`}
            aria-label={label}
            aria-description={description}
            disabled={pending || !availability.available}
            onClick={onClick}
          >
            {activeAction === action ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <Icon aria-hidden="true" />
            )}
            {compact ? null : label}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{description}</TooltipContent>
    </Tooltip>
  );
}

export function RunControlActions({
  activity,
  availability,
  compact = true,
  failure,
  locale,
  onCancel,
  onRecover,
  outcome,
  runId,
}: RunControlActionsProps): JSX.Element | null {
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  if (!availability) {
    return null;
  }

  const resolvedLocale = locale ?? applicationLanguage;
  const copy = resolveRunControlCopy(resolvedLocale);
  const { activeForRun, outcomeForRun, failureForRun } = presentRunControlReceipt(runId, {
    activity,
    outcome,
    failure,
  });
  const options = { activeAction: activeForRun?.action, compact, copy, pending: activity !== null };
  const feedback = failureForRun
    ? copy.failure(failureForRun.error.message)
    : outcomeForRun
      ? describeOutcome(outcomeForRun, resolvedLocale)
      : null;

  return (
    <div data-slot="run-control-actions" className="flex flex-wrap items-center gap-2">
      <RunControlActionButton
        {...options}
        action="cancel"
        availability={availability.cancel}
        onClick={onCancel}
      />
      <RunControlActionButton
        {...options}
        action="recover"
        availability={availability.recover}
        onClick={onRecover}
      />

      {feedback ? (
        <span
          data-slot="run-control-feedback"
          className={failureForRun ? 'text-sm text-red-300' : 'text-sm text-emerald-300'}
          role={failureForRun ? 'alert' : 'status'}
        >
          {feedback}
        </span>
      ) : null}
    </div>
  );
}

export type { RunControlActionsProps };
