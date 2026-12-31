/** Validate invocation-local freshness and catalog receipts at the process boundary. */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { classifyDbtCliFailure, toDbtCliFailureMessage } from '../src/dbtCliFailures.js';
import { confirmDbtMetadataCommand } from '../src/dbtCommandReceipt.js';
import { DbtDiagnosticCapture } from '../src/diagnostics/DbtDiagnosticCapture.js';

const metadata = { invocation_id: '52a6da56-533d-476b-aa96-ab8c86431f0f', dbt_version: '1.12.8' };
const source = 'source.demo.raw.orders';
const model = 'model.demo.report';
const sourceNode = { unique_id: source, resource_type: 'source' };
const location = { database: 'warehouse', schema: 'daily', name: 'amounts' };
const manifest = {
  metadata,
  sources: { [source]: sourceNode },
  nodes: {
    [model]: {
      unique_id: model,
      resource_type: 'model',
      ...location,
      alias: 'amounts',
      description: 'Private summary',
      columns: { amount: { description: 'Private amount' } },
    },
  },
};
const freshRow = {
  unique_id: source,
  status: 'pass',
  max_loaded_at: '2026-12-10T12:23:23.000123+00:00',
  snapshotted_at: '2026-12-10T12:23:42+00:00',
  max_loaded_at_time_ago_in_s: 18.999877,
  execution_time: 0.22,
  adapter_response: { rows_affected: 1, _message: 'Private operation' },
};
const age = { metadata, results: [freshRow] };
const table = {
  unique_id: model,
  metadata: { ...location, type: 'VIEW', owner: 'Private owner' },
  columns: {
    amount: { index: 2, name: 'amount', type: 'numeric(10, 2)', comment: 'Private column' },
    id: { index: 1, name: 'id', type: 'integer' },
    key: { index: 3, name: 'api_key', type: 'text' },
    raw: { index: 4, name: 'Private data', type: 'raw' },
  },
};
const catalog = { metadata, nodes: { [model]: table }, errors: null };

async function read(
  command: 'source' | 'docs',
  receipt: unknown,
  diagnostics = new DbtDiagnosticCapture(),
  project: unknown = manifest
): Promise<ReturnType<DbtDiagnosticCapture['finish']>> {
  const cwd = await mkdtemp(join(tmpdir(), 'dvt-dbt-command-'));
  const name = command === 'source' ? 'sources' : 'catalog';
  const expectedUniqueId = command === 'source' ? source : model;
  try {
    await writeFile(join(cwd, 'manifest.json'), JSON.stringify(project));
    if (receipt !== undefined) await writeFile(join(cwd, name + '.json'), JSON.stringify(receipt));
    await confirmDbtMetadataCommand(command, cwd, { cwd, diagnostics, expectedUniqueId });
    return diagnostics.finish();
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

describe('native source freshness receipt', () => {
  it.each(['pass', 'warn'])('accepts a single %s without copying query text', async (status) => {
    const facts = await read('source', { ...age, results: [{ ...freshRow, status }] });
    expect(facts).toMatchObject({
      invocationId: metadata.invocation_id,
      sourceAge: {
        ageSeconds: 18.999877,
        loadedAt: freshRow.max_loaded_at,
        checkedAt: freshRow.snapshotted_at,
      },
      result: { status, durationMs: 220, rowsAffected: 1 },
    });
    expect(JSON.stringify(facts)).not.toContain('Private');
  });
  it('retains the expired age for the failed attempt', async () => {
    const capture = new DbtDiagnosticCapture();
    const pending = read(
      'source',
      { ...age, results: [{ ...freshRow, status: 'error' }] },
      capture
    );
    await expect(pending).rejects.toThrow('DBT_SOURCE_EXPIRED');
    expect(capture.finish()).toMatchObject({
      result: { status: 'error' },
      sourceAge: { ageSeconds: 18.999877 },
    });
  });
  it.each([
    undefined,
    { ...age, metadata: {} },
    { ...age, results: [] },
    { ...age, results: [freshRow, freshRow] },
    { ...age, results: [{ ...freshRow, status: 'success' }] },
    { ...age, results: [{ ...freshRow, unique_id: 'source.demo.raw.other' }] },
    { ...age, results: [{ ...freshRow, max_loaded_at: 'invalid' }] },
  ])('refuses an unconfirmed resource %#', async (receipt) => {
    await expect(read('source', receipt)).rejects.toThrow('DBT_STEP_RESULT_UNCONFIRMED');
  });
});

describe('native docs generate receipt', () => {
  it('binds ordered physical columns and counts, excluding descriptions and sensitive names', async () => {
    const facts = await read('docs', catalog);
    expect(facts).toMatchObject({
      invocationId: metadata.invocation_id,
      result: { status: 'success' },
    });
    expect(facts.catalog).toEqual({
      columnCount: 4,
      documentedColumns: 1,
      documented: true,
      columns: [
        { name: 'id', type: 'integer' },
        { name: 'amount', type: 'numeric(10, 2)' },
      ],
    });
    expect(JSON.stringify(facts)).not.toMatch(/Private|api_key/u);
  });
  it('caps the column preview and counts every physical column', async () => {
    const columns = Object.fromEntries(
      Array.from({ length: 75 }, (_, n) => ['c' + n, { name: 'c' + n, index: n + 1, type: 'text' }])
    );
    const facts = await read('docs', { ...catalog, nodes: { [model]: { ...table, columns } } });
    expect(facts.catalog?.columnCount).toBe(75);
    expect(facts.catalog?.columns).toHaveLength(64);
  });
  it.each([
    undefined,
    { metadata, results: [{ unique_id: model, status: 'success' }] },
    { ...catalog, metadata: { invocation_id: '2f4d653b-cfa0-4075-b324-526941ad276a' } },
    { ...catalog, nodes: {} },
    { ...catalog, errors: ['Private database error'] },
    {
      ...catalog,
      nodes: { [model]: { ...table, metadata: { ...table.metadata, schema: 'other' } } },
    },
    {
      ...catalog,
      nodes: { [model]: { ...table, metadata: { ...table.metadata, name: 'AMOUNTS' } } },
    },
    { ...catalog, nodes: { [model]: { ...table, unique_id: 'model.demo.other' } } },
    { ...catalog, nodes: { [model]: { ...table, columns: {} } } },
  ])('refuses unreadable, missing, foreign or empty catalog %#', async (receipt) => {
    await expect(read('docs', receipt)).rejects.toThrow('DBT_CATALOG_MISSING');
  });
  it('requires the selected model in the same manifest', async () => {
    await expect(read('docs', catalog, undefined, { metadata, nodes: {} })).rejects.toThrow(
      'DBT_CATALOG_MISSING'
    );
  });
});

it.each(['DBT_CATALOG_MISSING', 'DBT_SOURCE_EXPIRED'])(
  'exposes an actionable safe reason for %s',
  (reason) => {
    const error = new Error(reason);
    expect(classifyDbtCliFailure(error)).toBe(reason);
    expect(toDbtCliFailureMessage(reason, error)).toMatch(/(model|source)/u);
  }
);
