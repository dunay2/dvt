/** Select only safe result facts from the same dbt invocation. */
import {
  DbtObservedResultSchema,
  DbtObservationsSchema,
  type DbtObservations,
  type DbtObservedResult,
} from '@dvt/contracts';

export function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function count(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function resultFacts(row: Record<string, unknown>): DbtObservedResult | undefined {
  const seconds = row['execution_time'];
  const response = record(row['adapter_response']);
  const facts = DbtObservedResultSchema.safeParse({
    status: row['status'],
    failures: count(row['failures']),
    rowsAffected: count(response['rows_affected']),
    durationMs: typeof seconds === 'number' ? seconds * 1000 : undefined,
  });
  return facts.data;
}

export function observedDbtResult(input: unknown, expectedId?: string): Partial<DbtObservations> {
  const document = record(input);
  const metadata = record(document['metadata']);
  const rows: unknown = document['results'];
  const selected = Array.isArray(rows)
    ? rows.map(record).filter((row) => row['unique_id'] === expectedId)
    : [];
  return {
    dbtVersion: DbtObservationsSchema.shape.dbtVersion.safeParse(metadata['dbt_version']).data,
    invocationId: DbtObservationsSchema.shape.invocationId.safeParse(metadata['invocation_id'])
      .data,
    result: expectedId && selected.length === 1 ? resultFacts(selected[0] ?? {}) : undefined,
  };
}
