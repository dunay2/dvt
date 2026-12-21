/**
 * Owned concern: render the route-contributed Run command with readiness help.
 * @decision Keep status in the shared tooltip instead of occupying header space.
 * @consequence A disabled command retains native gating and a focusable help target.
 */
import { FileSearch, ListTree, Play } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { runResultsHref } from '../../views/runs/runDetailNavigation';
import { topAppBarClasses } from './chrome';
import type { ShellTopBarCopy } from './copy';
import type { OperationalDrawerContribution } from './operationalDrawerContributionStore';
import styles from './ShellChrome.module.css';

type ShellRunStatusIndicatorProps = Readonly<{
  contribution: OperationalDrawerContribution | null;
  copy: ShellTopBarCopy;
}>;

function resolveRunReadinessLabel(
  { runs, preview }: OperationalDrawerContribution,
  copy: ShellTopBarCopy
): string {
  if (runs.activeRunId != null) {
    return copy.runningTemplate.replace('{runId}', runs.activeRunId);
  }
  if (runs.canStartRun) return copy.runReady;
  return preview.status === 'blocked' ? copy.previewRequired : copy.runBlocked;
}

export function ShellRunStatusIndicator({
  contribution,
  copy,
}: ShellRunStatusIndicatorProps): JSX.Element | null {
  if (contribution?.source !== 'canvas') {
    return null;
  }
  const { observedRun } = contribution.runs;
  const { review, destination } = contribution.preview;
  if (review) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-slot="shell-review-output"
        className={styles.reviewOutput}
        title={destination ? review.detail + ' · ' + destination : review.detail}
        aria-label={review.label}
        onClick={review.onReview}
      >
        <ListTree aria-hidden="true" className={topAppBarClasses.menuTriggerIcon} />
        <span className="truncate">{destination ?? review.label}</span>
      </Button>
    );
  }
  return (
    <>
      {destination && (
        <span
          className={styles.runDestination}
          data-slot="shell-plan-destination"
          title={destination}
        >
          {destination}
        </span>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-slot="shell-preview-command"
        className={topAppBarClasses.menuButton}
        aria-label={contribution.copy.previewAction}
        title={contribution.copy.previewAction}
        disabled={!contribution.preview.canPreview}
        onClick={contribution.preview.onPreviewExecutionPlan}
      >
        <FileSearch aria-hidden="true" className={topAppBarClasses.menuTriggerIcon} />
        <span className={styles.runCommandLabel}>{contribution.copy.previewAction}</span>
      </Button>
      <ShellRunCommand contribution={contribution} copy={copy} />
      {observedRun?.status === 'completed' && (
        <Button variant="ghost" size="sm" className={topAppBarClasses.menuButton} asChild>
          <Link to={runResultsHref(observedRun.runId)} data-slot="shell-run-result">
            {copy.viewRunResult}
          </Link>
        </Button>
      )}
    </>
  );
}

function ShellRunCommand({
  contribution,
  copy,
}: Readonly<{ contribution: OperationalDrawerContribution; copy: ShellTopBarCopy }>): JSX.Element {
  const [helpOpen, setHelpOpen] = useState(false);
  const { activeRunId, canStartRun } = contribution.runs;
  const runDisabled = activeRunId != null || !canStartRun;
  const statusLabel = resolveRunCommandHelp(contribution, copy);
  return (
    <Tooltip open={helpOpen} onOpenChange={setHelpOpen}>
      <TooltipTrigger asChild>
        <div
          data-slot="shell-run-status-indicator"
          className={styles.runStatusControl}
          role="group"
          tabIndex={runDisabled ? 0 : undefined}
          aria-label={copy.canvasRunStatusTemplate.replace('{status}', statusLabel)}
          onClick={(event) => {
            if (!runDisabled) return;
            // A tap has no hover; prevent Radix's click dismissal only for blocked Run help.
            event.preventDefault();
            setHelpOpen(true);
          }}
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-slot="shell-run-command"
            className={topAppBarClasses.menuButton}
            disabled={runDisabled}
            onClick={contribution.runs.onStartRun}
            aria-label={copy.runCommand}
          >
            <Play aria-hidden="true" className={topAppBarClasses.menuTriggerIcon} />
            <span className={styles.runCommandLabel}>{copy.runCommand}</span>
          </Button>
        </div>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6} className={styles.runStatusTooltip}>
        {statusLabel}
      </TooltipContent>
    </Tooltip>
  );
}

function resolveRunCommandHelp(
  contribution: OperationalDrawerContribution,
  copy: ShellTopBarCopy
): string {
  const { activeRunId, observedRun, canStartRun } = contribution.runs;
  const readiness = resolveRunReadinessLabel(contribution, copy);
  if (activeRunId != null) return readiness;
  const previousStatus = resolvePreviousRunLabel(observedRun, copy);
  if (previousStatus == null) return readiness;
  return canStartRun ? previousStatus : `${previousStatus}. ${readiness}`;
}

function resolvePreviousRunLabel(
  run: OperationalDrawerContribution['runs']['observedRun'],
  copy: ShellTopBarCopy
): string | undefined {
  switch (run?.status) {
    case 'completed':
      return copy.completedRunTemplate.replace('{runId}', run.runId);
    case 'failed':
      return copy.failedRunTemplate.replace('{runId}', run.runId);
    case 'cancelled':
      return copy.cancelledRunTemplate.replace('{runId}', run.runId);
    default:
      return undefined;
  }
}
