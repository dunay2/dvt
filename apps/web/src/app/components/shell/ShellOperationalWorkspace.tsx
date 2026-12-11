/** Owned concern: show the existing operational reads in the workbench from the left rail. */
import { Suspense, lazy, useSyncExternalStore } from 'react';

import type { ApplicationLanguage } from '../../stores/applicationLanguageStore';
import type { ShellFeedbackEntry, ShellFeedbackHistory } from '../../ports/shellFeedback';
import { useShellFeedbackHistory } from '../../services/AppServicesContext';
import { resolveRunEventFeedHealthCopy } from '../../services/runs/runEventFeedHealthCopy';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useConsoleLogStream } from '../console/useConsoleLogStream';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import {
  routeWorkbenchClassName,
  routeWorkbenchHeaderBandClassName,
} from '../workbench/RouteWorkbenchFrame';
import { buildBottomOperationalDrawerLogModel } from './bottomOperationalDrawerLogModel';
import { BottomOperationalProblemsPanel } from './OperationalDrawerPanels';
import { useOperationalDrawerContributionStore } from './operationalDrawerContributionStore';
import type { ShellTopBarCopy } from './copy';
import type { ShellOperationalView } from './types';
import styles from './ShellOperationalWorkspace.module.css';

const XtermConsole = lazy(() => import('../console/XtermConsole'));

function OperationalLogBody({
  model,
  onRetry,
}: Readonly<{
  model: ReturnType<typeof buildBottomOperationalDrawerLogModel>;
  onRetry: () => void;
}>): JSX.Element {
  if (model.kind === 'idle') {
    return (
      <div data-slot="shell-operational-log-idle" className={styles.bodyMessage}>
        {model.message}
      </div>
    );
  }

  return (
    <div className={styles.logBody}>
      <div
        role="status"
        aria-live="polite"
        data-slot="shell-operational-feed-health"
        data-state={model.healthState}
        className={styles.feedHealth}
      >
        <Badge variant="outline" className={styles.feedHealthBadge}>
          {model.statusLabel}
        </Badge>
        {model.runLabel == null ? null : (
          <Badge
            variant="outline"
            className={styles.runBadge}
            data-slot="shell-operational-log-run"
          >
            {model.runLabel}
          </Badge>
        )}
        <span className={styles.feedHealthMessage}>{model.message}</span>
        {model.canRetry ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={styles.feedRetry}
            data-slot="shell-operational-feed-retry"
            onClick={onRetry}
          >
            {model.retryLabel}
          </Button>
        ) : null}
      </div>

      {model.lines.length > 0 ? (
        <Suspense
          fallback={
            <div data-slot="shell-operational-log-terminal-loading" className={styles.bodyMessage}>
              {model.terminalLoadingLabel}
            </div>
          }
        >
          <div data-slot="shell-operational-log-stream" className={styles.stream}>
            <XtermConsole key={model.runLabel} lines={[...model.lines]} />
          </div>
        </Suspense>
      ) : null}
    </div>
  );
}

export function ShellOperationalWorkspace({
  view,
  copy,
  onReturnToWorkspace,
}: Readonly<{
  view: ShellOperationalView;
  copy: ShellTopBarCopy;
  onReturnToWorkspace?: () => void;
}>): JSX.Element {
  const contribution = useOperationalDrawerContributionStore((state) =>
    view === 'problems' ? state.contribution : null
  );
  const isLog = view === 'log';
  const title = isLog ? copy.operationalDrawerLog : copy.operationalDrawerProblems;
  const problems =
    contribution == null ? (
      <p className={styles.bodyMessage}>{copy.modelViewUnavailable}</p>
    ) : (
      <BottomOperationalProblemsPanel
        contribution={contribution}
        onReturnToWorkspace={onReturnToWorkspace}
      />
    );
  return (
    <section
      id="shell-operational-workspace"
      data-slot="shell-operational-workspace"
      data-view={view}
      aria-labelledby="shell-operational-workspace-title"
      className={routeWorkbenchClassName}
    >
      <header className={routeWorkbenchHeaderBandClassName}>
        <h1 id="shell-operational-workspace-title" className={styles.title}>
          {title}
        </h1>
      </header>
      <div className={styles.content}>
        {isLog ? <OperationalLogView title={title} copy={copy} /> : problems}
      </div>
    </section>
  );
}

function OperationalLogView({
  title,
  copy,
}: Readonly<{ title: string; copy: ShellTopBarCopy }>): JSX.Element {
  const locale = useApplicationLanguageStore((state) => state.language);
  const { lines, runId, health, retry } = useConsoleLogStream();
  const history = useShellFeedbackHistory();
  const model = buildBottomOperationalDrawerLogModel({
    title,
    runId,
    health,
    copy: resolveRunEventFeedHealthCopy(locale),
    lines,
  });
  const runLog = <OperationalLogBody model={model} onRetry={retry} />;
  return history == null ? (
    runLog
  ) : (
    <OperationalFeedbackHistory
      history={history}
      copy={copy}
      locale={locale}
      hasRun={model.kind === 'active'}
    >
      {runLog}
    </OperationalFeedbackHistory>
  );
}

function OperationalFeedbackHistory({
  history,
  copy,
  locale,
  children,
  hasRun,
}: Readonly<{
  history: ShellFeedbackHistory;
  copy: ShellTopBarCopy;
  locale: ApplicationLanguage;
  hasRun: boolean;
  children: React.ReactNode;
}>): JSX.Element {
  const entries = useSyncExternalStore(history.subscribe, history.getSnapshot);
  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'medium' });
  return (
    <div className={styles.logBody}>
      <section
        data-slot="shell-feedback-history"
        data-has-run={hasRun}
        className={styles.history}
        aria-label={copy.feedbackHistoryTitle}
      >
        <h2 className={styles.historyTitle}>{copy.feedbackHistoryTitle}</h2>
        {entries.length === 0 ? (
          <p className={styles.historyEmpty}>{copy.feedbackHistoryEmpty}</p>
        ) : (
          <ol className={styles.historyList}>
            {entries.map((entry) => (
              <li
                key={entry.id}
                className={styles.historyRow}
                data-severity={entry.severity}
                data-operation={entry.operation?.action}
              >
                <time dateTime={entry.recordedAt}>
                  {formatter.format(new Date(entry.recordedAt))}
                </time>
                <span className={styles.historySeverity}>
                  {entry.severity === 'error'
                    ? copy.feedbackHistoryError
                    : copy.feedbackHistorySuccess}
                </span>
                <div className={styles.historyMessage}>
                  <span>{entry.message}</span>
                  <CanvasOperationDetails
                    operation={entry.operation}
                    principalLabel={copy.feedbackHistoryPrincipal}
                  />
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
      {hasRun || entries.length === 0 ? <div className={styles.stream}>{children}</div> : null}
    </div>
  );
}

function CanvasOperationDetails({
  operation,
  principalLabel,
}: Readonly<{
  operation: ShellFeedbackEntry['operation'];
  principalLabel: string;
}>): JSX.Element | null {
  if (operation == null) return null;
  return (
    <span className={styles.historyOperation}>
      <strong>{operation.title}</strong>
      <span>{principalLabel.replace('{principal}', () => operation.principalId)}</span>
    </span>
  );
}
