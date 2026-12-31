/** Verify the command-specific native artifact in the new target for this invocation. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { DbtSourceAgeSchema, type DbtObservations } from '@dvt/contracts';

import { dbtCatalog } from './dbtCatalog.js';
import type { DbtCliCommandOptions } from './dbtCliTypes.js';
import { observedDbtResult, record } from './diagnostics/dbtNativeResult.js';

type MetadataCommand = 'source' | 'docs';
type Facts = Partial<DbtObservations>;
type Fields = Record<string, unknown>;
const unconfirmed = 'DBT_STEP_RESULT_UNCONFIRMED';

async function read(target: string, name: string): Promise<Fields> {
  try {
    return record(JSON.parse(await readFile(join(target, name), 'utf8')));
  } catch {
    return {};
  }
}

function freshnessRow(receipt: Fields): Fields {
  const rows = receipt['results'];
  if (!Array.isArray(rows)) throw new Error(unconfirmed);
  if (rows.length !== 1) throw new Error(unconfirmed);
  return record(rows[0]);
}

function freshness(receipt: Fields, facts: Facts): Facts {
  if (!['pass', 'warn', 'error'].includes(facts.result?.status ?? '')) throw new Error(unconfirmed);
  const row = freshnessRow(receipt);
  const age = DbtSourceAgeSchema.safeParse({
    loadedAt: row['max_loaded_at'],
    checkedAt: row['snapshotted_at'],
    ageSeconds: row['max_loaded_at_time_ago_in_s'],
  });
  if (!age.success) throw new Error(unconfirmed);
  return { ...facts, sourceAge: age.data };
}

const receiptRules = {
  source: { resource: 'source', collection: 'sources', failure: unconfirmed },
  docs: { resource: 'model', collection: 'nodes', failure: 'DBT_CATALOG_MISSING' },
} as const;

function verifiedResource(
  command: MetadataCommand,
  id: string,
  manifest: Fields,
  facts: Facts
): Fields {
  const { resource, collection, failure } = receiptRules[command];
  const node = record(record(manifest[collection])[id]);
  const invocationId = record(manifest['metadata'])['invocation_id'];
  if (!facts.invocationId || facts.invocationId !== invocationId) throw new Error(failure);
  if (node['unique_id'] !== id || node['resource_type'] !== resource) throw new Error(failure);
  return node;
}

function confirm(command: MetadataCommand, id: string, manifest: Fields, receipt: Fields): Facts {
  const facts = observedDbtResult(receipt, id);
  const node = verifiedResource(command, id, manifest, facts);
  if (command === 'source') return freshness(receipt, facts);
  return { ...facts, catalog: dbtCatalog(node, receipt, id), result: { status: 'success' } };
}

export async function confirmDbtMetadataCommand(
  command: MetadataCommand,
  target: string,
  options: DbtCliCommandOptions
): Promise<void> {
  const { expectedUniqueId: id, diagnostics } = options;
  if (!id) throw new Error(unconfirmed);
  const [manifest, receipt] = await Promise.all([
    read(target, 'manifest.json'),
    read(target, command === 'source' ? 'sources.json' : 'catalog.json'),
  ]);
  const facts = confirm(command, id, manifest, receipt);
  diagnostics?.observe(() => diagnostics.recordMetadata(facts));
  if (facts.result?.status === 'error') throw new Error('DBT_SOURCE_EXPIRED');
}
