/** Display measured wall and PostgreSQL times separately from the prior volume forecast. */
import type {
  CanvasPostgresExperiment,
  CanvasPostgresExperimentHistory,
  PostgresExperimentRange,
  PostgresExperimentSnapshot,
  PostgresExperimentVolume,
} from '@dvt/contracts';
import type { ReactNode } from 'react';
import { postgresInspectionVersion } from '../postgresInspectionVersion';
import { ExperimentProvenance } from './ExperimentProvenance';
import type { ExperimentCopy } from './canvasExperimentCopy';

type Report = Readonly<{
  receipt: CanvasPostgresExperiment;
  history: CanvasPostgresExperimentHistory;
  copy: ExperimentCopy;
  language: string;
}>;
type Format = (value: number) => string;

function Grid({
  columns,
  children,
}: Readonly<{ columns: readonly string[]; children: ReactNode }>): JSX.Element {
  return (
    <div className="overflow-auto">
      <table className="w-full whitespace-nowrap text-right tabular-nums [&_th]:font-medium [&_td]:px-2 [&_th]:px-2 [&_tr]:h-7 [&_tr]:border-b [&_tr]:border-(--border-subtle) [&_tr>:first-child]:text-left">
        <thead className="text-(--text-muted)">
          <tr>
            {columns.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Summary({
  receipt,
  copy,
  format,
}: Pick<Report, 'receipt' | 'copy'> & Readonly<{ format: Format }>): JSX.Element {
  const { snapshot } = receipt.observation ?? {};
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
        <strong data-slot="canvas-experiment-status">{copy.status[receipt.status]}</strong>
        {receipt.elapsedMs !== undefined && (
          <span>
            {copy.duration} · {format(Math.round(receipt.elapsedMs * 100) / 100)} ms
          </span>
        )}
        <span>
          {copy.compile} · {format(Math.round(receipt.compilationMs * 100) / 100)} ms
        </span>
        <span>
          {copy.limit} · {receipt.request.limit}
        </span>
      </div>
      {snapshot && (
        <p className="text-(--text-muted)">
          PostgreSQL {postgresInspectionVersion(snapshot.version)} ·{' '}
          {copy.equivalent[snapshot.equivalence]}
          {snapshot.orderChecked && snapshot.equivalence === 'equal' && ' · ' + copy.ordered} ·{' '}
          {copy.output} · {format(snapshot.outputRows)}
        </p>
      )}
    </div>
  );
}

function duration(range: PostgresExperimentRange | null, format: Format): string {
  return range
    ? format(range.median) + ' [' + format(range.lower) + ' – ' + format(range.upper) + ']'
    : '—';
}

function VolumeGrid({
  copy,
  rows,
  format,
}: Readonly<{
  copy: ExperimentCopy;
  rows: readonly PostgresExperimentVolume[];
  format: Format;
}>): JSX.Element {
  return (
    <Grid columns={[copy.input, copy.pairs, 'A · ms', 'B · ms', copy.failures, copy.timeouts]}>
      {rows.map((row) => (
        <tr key={row.volume}>
          <td>{format(row.volume)}</td>
          <td>{row.pairs}</td>
          <td>{duration(row.A, format)}</td>
          <td>{duration(row.B, format)}</td>
          <td>{row.failures}</td>
          <td>{row.timeouts}</td>
        </tr>
      ))}
    </Grid>
  );
}

function Forecast({
  receipt,
  history,
  copy,
  format,
}: Omit<Report, 'language'> & Readonly<{ format: Format }>): JSX.Element | null {
  const prior = receipt.observation?.forecast;
  if (!receipt.request.targetVolume) return null;
  if (!prior)
    return (
      <p>
        {copy.forecast} · {format(receipt.request.targetVolume)} · {copy.insufficient}
      </p>
    );
  const observed = history.contrasts?.find((row) => row.requestId === receipt.request.requestId);
  return (
    <section className="space-y-1" data-slot="canvas-experiment-forecast">
      <h4 className="font-semibold">
        {copy.forecast} · {format(prior.volume)} ({format(prior.from)} – {format(prior.to)})
      </h4>
      <p className="text-(--text-muted)">{copy.forecastRule}</p>
      <Grid columns={[copy.input, 'A · ms', 'B · ms']}>
        <tr>
          <td>{copy.forecast}</td>
          <td>{duration(prior.A, format)}</td>
          <td>{duration(prior.B, format)}</td>
        </tr>
        {observed && (
          <tr>
            <td>
              {copy.actual} · {observed.observedRequestId.slice(0, 8)}
            </td>
            <td>{duration(observed.measured.A, format)}</td>
            <td>{duration(observed.measured.B, format)}</td>
          </tr>
        )}
      </Grid>
      {!observed && <p className="text-(--text-muted)">{copy.waiting}</p>}
    </section>
  );
}

function Attempts({
  receipt,
  copy,
  language,
  format,
}: Omit<Report, 'history'> & Readonly<{ format: Format }>): JSX.Element {
  const time = new Intl.DateTimeFormat(language, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
  });
  return (
    <details data-slot="canvas-experiment-attempts">
      <summary className="cursor-pointer font-semibold">
        {copy.attempts} · {receipt.attempts.length}
      </summary>
      <Grid
        columns={[
          copy.pair,
          copy.variant,
          copy.start,
          copy.statusLabel,
          copy.rows,
          copy.planning + ' · ms',
          copy.execution + ' · ms',
          copy.elapsed + ' · ms',
        ]}
      >
        {receipt.attempts.map((row) => (
          <tr key={row.pair + row.variant}>
            <td>{row.pair || copy.warmup}</td>
            <td>{row.variant}</td>
            <td>{time.format(new Date(row.startedAt))}</td>
            <td>{copy.status[row.status]}</td>
            {row.status === 'ok' ? (
              <>
                <td>
                  {row.rows}
                  {row.truncated && '+'}
                </td>
                <td>{format(row.planningMs)}</td>
                <td>{format(row.executionMs)}</td>
              </>
            ) : (
              <td colSpan={3}>—</td>
            )}
            <td>{format(row.elapsedMs)}</td>
          </tr>
        ))}
      </Grid>
    </details>
  );
}

function Distribution({
  snapshot,
  copy,
  format,
}: Readonly<{
  snapshot: PostgresExperimentSnapshot;
  copy: ExperimentCopy;
  format: Format;
}>): JSX.Element {
  return (
    <details>
      <summary className="cursor-pointer font-semibold">{copy.distribution}</summary>
      <Grid
        columns={[copy.input, copy.rows, copy.distinct, copy.duplicates, copy.nulls, copy.maximum]}
      >
        {(['left', 'right'] as const).map((key) => {
          const row = snapshot[key];
          return (
            <tr key={key}>
              <td>{copy[key]}</td>
              <td>{format(row.rows)}</td>
              <td>{format(row.distinctKeys)}</td>
              <td>{format(row.duplicateKeys)}</td>
              <td>{format(row.nulls)}</td>
              <td>{format(row.maxFrequency)}</td>
            </tr>
          );
        })}
      </Grid>
    </details>
  );
}

export function ExperimentReport({ receipt, history, copy, language }: Report): JSX.Element {
  const { format } = new Intl.NumberFormat(language, { maximumFractionDigits: 4 });
  const rows = history.volumes.filter(
    (row) => row.contextSha256 === receipt.observation?.contextSha256
  );
  return (
    <div className="space-y-4">
      <Summary receipt={receipt} copy={copy} format={format} />
      {rows.length > 0 && (
        <section className="space-y-1">
          <h4 className="font-semibold">{copy.measurements}</h4>
          <p className="text-(--text-muted)">{copy.range}</p>
          <VolumeGrid rows={rows} copy={copy} format={format} />
        </section>
      )}
      <Forecast receipt={receipt} history={history} copy={copy} format={format} />
      <p className="text-(--text-muted)">{copy.timing}</p>
      <Attempts receipt={receipt} copy={copy} language={language} format={format} />
      {receipt.observation && (
        <Distribution snapshot={receipt.observation.snapshot} copy={copy} format={format} />
      )}
      <ExperimentProvenance receipt={receipt} statements={history.statements} copy={copy} />
    </div>
  );
}
