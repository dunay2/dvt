/** Only public, correlated evidence from the provider may cross back to the browser. */
import { isSha256HexString } from '@dvt/contracts';

function exactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  return (
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
  );
}

const EVIDENCE = 'RAVEN_AIRFLOW_EVIDENCE ';
const FIELDS = [
  'dagRunId',
  'dagState',
  'runId',
  'status',
  'attempts',
  'denied',
  'duplicate',
  'planDigest',
  'fileDigest',
] as const;
export type AirflowReceipt = Readonly<{
  dagRunId: string;
  dagState: 'success' | 'failed';
  runId: string;
  status: 'COMPLETED' | 'FAILED';
  attempts: 2;
  denied: 401;
  duplicate: true;
  planDigest: string;
  fileDigest: string;
}>;

function verifiedRetry(item: Record<string, unknown>): boolean {
  return item.attempts === 2 && item.denied === 401 && item.duplicate === true;
}

function matchDag(item: Record<string, unknown>): boolean {
  return (
    typeof item.dagRunId === 'string' &&
    /^manual__[\dT:+.Z-]+$/u.test(item.dagRunId) &&
    ((item.status === 'COMPLETED' && item.dagState === 'success') ||
      (item.status === 'FAILED' && item.dagState === 'failed'))
  );
}

function digest(value: unknown): boolean {
  return typeof value === 'string' && isSha256HexString(value);
}

function verifiedEvidence(value: unknown): value is AirflowReceipt {
  return (
    exactKeys(value, FIELDS) &&
    verifiedRetry(value) &&
    matchDag(value) &&
    typeof value.runId === 'string' &&
    /^run_[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/u.test(value.runId) &&
    digest(value.fileDigest) &&
    digest(value.planDigest)
  );
}

export function readAirflowReceipt(stdout: string): AirflowReceipt {
  const error = new Error('Invalid Airflow evidence');
  const results = stdout.split(/\r?\n/u).filter((line) => line.startsWith(EVIDENCE));
  if (results.length !== 1) throw error;
  let value: unknown;
  try {
    value = JSON.parse(results[0]!.slice(EVIDENCE.length));
  } catch {
    throw error;
  }
  if (!verifiedEvidence(value)) throw error;
  return value;
}
