/** Matched pairs only, with empirical quartiles and interpolation inside observed volumes. */
import { asSha256HexString } from '@dvt/contracts';
import type {
  CanvasPostgresExperiment,
  CanvasPostgresExperimentHistory,
  PostgresExperimentAttempt,
  PostgresExperimentVolume,
  PostgresExperimentForecast,
  PostgresExperimentRange,
} from '@dvt/contracts';

export type TimedPreview = Readonly<{
  id: string;
  contextSha256: string;
  volume: number;
  attempts: readonly PostgresExperimentAttempt[];
}>;
type Group = {
  A: number[];
  B: number[];
  failures: number;
  timeouts: number;
  volume: number;
  contextSha256: string;
  ids: string[];
};

export function timedPreviews(records: readonly CanvasPostgresExperiment[]): TimedPreview[] {
  return records.flatMap(({ request, observation, attempts }) => {
    if (observation?.snapshot.equivalence !== 'equal') return [];
    const {
      snapshot: { left, right },
      contextSha256,
    } = observation;
    return [{ contextSha256, id: request.requestId, volume: left.rows + right.rows, attempts }];
  });
}

function collect(group: Group, run: TimedPreview): void {
  const { attempts } = run;
  group.failures += attempts.filter((x) => x.status === 'failed').length;
  group.timeouts += attempts.filter((x) => x.status === 'timeout').length;
  const before = group.A.length;
  for (let i = 2; i < attempts.length; i += 2) {
    const first = attempts[i]!;
    const second = attempts[i + 1];
    if (first.status !== 'ok' || second?.status !== 'ok') continue;
    group[first.variant].push(first.executionMs);
    group[second.variant].push(second.executionMs);
  }
  if (group.A.length > before) group.ids.push(run.id);
}

function groupPairs(records: readonly TimedPreview[]): Group[] {
  const groups = new Map<string, Group>();
  for (const record of records) {
    const { contextSha256, volume } = record;
    const key = contextSha256 + '/' + volume;
    const group = groups.get(key) ?? {
      A: [],
      B: [],
      failures: 0,
      timeouts: 0,
      volume,
      contextSha256,
      ids: [],
    };
    collect(group, record);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.volume - b.volume);
}

function interpolate(a: number, b: number, fraction: number): number {
  return a + (b - a) * fraction;
}

function quartiles(times: readonly number[]): PostgresExperimentRange {
  const values = [...times].sort((a, b) => a - b);
  function percentile(p: number): number {
    const index = (values.length - 1) * p;
    const left = Math.floor(index);
    return interpolate(values[left]!, values[Math.ceil(index)]!, index - left);
  }
  return { lower: percentile(0.25), median: percentile(0.5), upper: percentile(0.75) };
}

export function previewVolumes(records: readonly TimedPreview[]): PostgresExperimentVolume[] {
  return groupPairs(records).map(({ volume, contextSha256, A, B, failures, timeouts }) => ({
    volume,
    contextSha256: asSha256HexString(contextSha256),
    pairs: A.length,
    failures,
    timeouts,
    A: A.length ? quartiles(A) : null,
    B: B.length ? quartiles(B) : null,
  }));
}

/** Match only the first later, independently completed campaign under that exact context. */
export function forecastContrasts(
  records: readonly CanvasPostgresExperiment[]
): NonNullable<CanvasPostgresExperimentHistory['contrasts']> {
  const completed = records
    .filter((e) => e.status === 'completed')
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const observed = timedPreviews(completed);
  return records.flatMap(({ request, observation, endedAt }) => {
    const forecast = observation?.forecast;
    if (!forecast || !endedAt) return [];
    const index = observed.findIndex(
      (run, i) =>
        completed[i]!.startedAt > endedAt &&
        run.contextSha256 === observation.contextSha256 &&
        run.volume === forecast.volume
    );
    if (index < 0) return [];
    const later = observed[index]!;
    return [
      {
        requestId: request.requestId,
        observedRequestId: later.id,
        measured: previewVolumes([later])[0]!,
      },
    ];
  });
}

function predict(first: number[], second: number[], fraction: number): PostgresExperimentRange {
  const a = quartiles(first),
    b = quartiles(second);
  return {
    lower: interpolate(a.lower, b.lower, fraction),
    median: interpolate(a.median, b.median, fraction),
    upper: interpolate(a.upper, b.upper, fraction),
  };
}

export function estimatePreview(
  records: readonly TimedPreview[],
  context: string,
  volume: number
): PostgresExperimentForecast | undefined {
  const matched = groupPairs(records).filter(
    (group) => group.contextSha256 === context && group.A.length >= 4
  );
  const a = matched.filter((group) => group.volume <= volume).at(-1);
  const b = matched.find((group) => group.volume >= volume);
  if (!a || !b) return undefined;
  const fraction = a === b ? 0 : (volume - a.volume) / (b.volume - a.volume);
  return {
    volume,
    from: a.volume,
    to: b.volume,
    evidence: [...new Set([...a.ids, ...b.ids])],
    A: predict(a.A, b.A, fraction),
    B: predict(a.B, b.B, fraction),
  };
}
