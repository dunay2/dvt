/** Owned concern: present bounded native dbt observations alongside the plan and attempt. */
import { isDbtUnitTestId, type DbtStepEvidence } from '@dvt/contracts';
import { DbtResourceEvidence } from './DbtResourceEvidence';
import type { DbtEvidenceCopy } from './dbtStepEvidenceCopy';

function Fact({
  label,
  value,
}: Readonly<{ label: string; value: string | number | undefined }>): JSX.Element | null {
  if (value === undefined) return null;
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono">{value}</dd>
    </div>
  );
}

function commandTitle(evidence: DbtStepEvidence, copy: DbtEvidenceCopy): string {
  const command = 'dbt ' + evidence.command;
  return isDbtUnitTestId(evidence.stepId) ? command + ' · ' + copy.unit : command;
}

export function DbtEvidenceReport({
  evidence,
  digest,
  copy,
  children,
}: Readonly<{
  children?: import('react').ReactNode;
  evidence: DbtStepEvidence;
  digest: string;
  copy: DbtEvidenceCopy;
}>): JSX.Element {
  const { observations, logicalAttemptId, activityAttempt, planSha256 } = evidence;
  const { result, events } = observations;
  return (
    <section data-slot="dbt-step-evidence" className="flex min-h-0 flex-col gap-3 text-sm">
      <h3 className="font-mono font-semibold">{commandTitle(evidence, copy)}</h3>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Fact label={copy.result} value={result?.status} />
        <Fact label={copy.failures} value={result?.failures} />
        <Fact label={copy.rows} value={result?.rowsAffected} />
        <Fact
          label={copy.duration}
          value={
            result?.durationMs === undefined ? undefined : Math.round(result.durationMs) + ' ms'
          }
        />
        <Fact label={copy.attempt} value={logicalAttemptId} />
        <Fact label={copy.activity} value={activityAttempt} />
        <Fact label={copy.version} value={observations.dbtVersion} />
      </dl>
      <DbtResourceEvidence observations={observations} copy={copy} />
      {children}
      <details>
        <summary className="cursor-pointer text-xs">{copy.identity}</summary>
        <dl className="mt-1 grid gap-2 break-all text-xs">
          <Fact label={copy.outcome} value={evidence.outcome} />
          <Fact label={copy.started} value={evidence.startedAt} />
          <Fact label={copy.finished} value={evidence.finishedAt} />
          <Fact label={copy.invocation} value={observations.invocationId} />
          <Fact label={copy.plan} value={planSha256} />
          <Fact label={copy.artifact} value={digest} />
        </dl>
      </details>
      {observations.truncated && <p>{copy.truncated}</p>}
      {observations.malformed > 0 && (
        <p>
          {copy.malformed} · {observations.malformed}
        </p>
      )}
      {events.length === 0 ? (
        <p>{copy.empty}</p>
      ) : (
        <ol
          aria-label={copy.events}
          tabIndex={0}
          className="max-h-60 overflow-auto rounded border font-mono text-xs"
        >
          {events.map((event, index) => (
            <li
              className="flex flex-wrap gap-2 border-b p-2 last:border-b-0"
              key={[event.at, event.code, index].join('-')}
            >
              <time dateTime={event.at} className="text-muted-foreground">
                {event.at.slice(11, 23)} UTC
              </time>
              <span>{event.code}</span>
              <span>{event.level}</span>
              <span>{event.name}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
