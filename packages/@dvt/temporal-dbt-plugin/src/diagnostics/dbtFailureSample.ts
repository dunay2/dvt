/** Identify the single dbt-managed failure table. No SQL or raw manifest leaves this boundary. */
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  DbtAuditIdentifierSchema,
  DbtObservationsSchema,
  DbtSampleColumnsSchema,
} from '@dvt/contracts';

import { dbtTestFailureCount } from '../dbtRunResult.js';

import { record } from './dbtNativeResult.js';

export type DbtFailureSampleRequest = Readonly<{
  database: string;
  schema: string;
  relation: string;
  columns: readonly string[];
  invocationId: string;
}>;
export type DbtFailureSampleSource = Readonly<{
  connectionId: string;
  credentialRef: string;
  request: DbtFailureSampleRequest;
}>;

function invocation(document: unknown): string | undefined {
  return DbtObservationsSchema.shape.invocationId.safeParse(
    record(record(document)['metadata'])['invocation_id']
  ).data;
}

function optedInColumns(node: Record<string, unknown>): string[] | undefined {
  const config = record(node['config']);
  if (config['store_failures'] !== true || config['store_failures_as'] !== 'table')
    return undefined;
  if (config['schema'] !== 'dbt_test__audit') return undefined;
  return DbtSampleColumnsSchema.safeParse(record(config['meta'])['raven_sample_columns']).data;
}

function nativeRelation(
  node: Record<string, unknown>,
  result: Record<string, unknown>
): Pick<DbtFailureSampleRequest, 'database' | 'schema' | 'relation'> | undefined {
  const database = DbtAuditIdentifierSchema.safeParse(node['database']).data;
  const schema = DbtAuditIdentifierSchema.safeParse(node['schema']).data;
  const relation = DbtAuditIdentifierSchema.safeParse(node['alias']).data;
  if (!database || !relation) return undefined;
  if (!schema?.endsWith('_dbt_test__audit')) return undefined;
  const name = [database, schema, relation].map((part) => '"' + part + '"').join('.');
  if (name !== result['relation_name'] || name !== node['relation_name']) return undefined;
  return { database, schema, relation };
}

function failedResult(artifact: unknown, expectedId: string): Record<string, unknown> | undefined {
  const rows = record(artifact)['results'];
  if (!Array.isArray(rows) || dbtTestFailureCount(rows, expectedId) === undefined) return undefined;
  return rows.map(record).find((entry) => entry['unique_id'] === expectedId);
}

function declaredTest(manifest: unknown, expectedId: string): Record<string, unknown> | undefined {
  const node = record(record(record(manifest)['nodes'])[expectedId]);
  if (node['resource_type'] !== 'test' || node['unique_id'] !== expectedId) return undefined;
  return node;
}

export function resolveFailureSampleRequest(
  artifact: unknown,
  manifest: unknown,
  expectedId: string
): DbtFailureSampleRequest | undefined {
  const invocationId = invocation(artifact);
  if (!invocationId || invocationId !== invocation(manifest)) return undefined;
  const node = declaredTest(manifest, expectedId),
    result = failedResult(artifact, expectedId);
  if (!node || !result) return undefined;
  const columns = optedInColumns(node);
  const source = nativeRelation(node, result);
  return columns && source ? { ...source, columns, invocationId } : undefined;
}

export async function readFailureSampleRequest(
  target: string,
  results: unknown,
  expectedId: string
): Promise<DbtFailureSampleRequest | undefined> {
  try {
    const path = join(target, 'manifest.json');
    const info = await lstat(path);
    if (!info.isFile() || info.size > 32 * 1024 * 1024) return undefined;
    const manifest: unknown = JSON.parse(await readFile(path, 'utf8'));
    return resolveFailureSampleRequest(results, manifest, expectedId);
  } catch {
    return undefined;
  }
}
