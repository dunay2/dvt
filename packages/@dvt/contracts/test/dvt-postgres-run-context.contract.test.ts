import { describe, expect, it } from 'vitest';

import {
  ContractValidationError,
  dvtPostgresSourcePublications,
  parseRunExecutionContext,
} from '../src/index.js';

const BASE_CONTEXT = {
  schemaVersion: 'v1.0',
  planId: 'a'.repeat(64),
  planVersion: '1.0',
  planSha256: 'b'.repeat(64),
  tenantId: 'tenant-a',
  projectId: 'project-a',
  environmentId: 'env-a',
  targetAdapter: 'temporal',
  createdAtIso: '2026-09-15T00:00:00.000Z',
  createdBy: 'operator-a',
} as const;

const CONNECTION = {
  connectionRef: {
    schemaVersion: 'connection-ref.v1',
    connectionId: 'warehouse-a',
    provider: 'postgres',
  },
  credentialRef: 'postgres:warehouse-a',
};
const BINDING = {
  stepId: 'transform-a',
  schema: 'public',
  relation: 'orders',
  workloadSha256: 'a'.repeat(64),
  publicationToken: 'c'.repeat(64),
  expectedPredecessorToken: 'absent',
};
const SECOND = {
  ...BINDING,
  stepId: 'transform-b',
  relation: 'customers',
  workloadSha256: 'b'.repeat(64),
  publicationToken: 'd'.repeat(64),
  expectedPredecessorToken: '1'.repeat(64),
};

function context(publications: unknown[]): Record<string, unknown> {
  return { schemaVersion: 'dvt-postgres-run.v1', ...CONNECTION, publications };
}

function parse(plugin: unknown, key = 'dvt-postgres'): ReturnType<typeof parseRunExecutionContext> {
  return parseRunExecutionContext({ ...BASE_CONTEXT, pluginContexts: { [key]: plugin } });
}

describe('DVT PostgreSQL run context', () => {
  it('matches each physical producer only once and keeps schema, case and own predecessor distinct', () => {
    const source = {
      schema: 'public',
      table: 'orders',
      columns: [{ name: 'id', postgresType: 'bigint' }],
    };
    const inputs = [
      source,
      source,
      { ...source, table: 'CUSTOMERS' },
      { ...source, schema: 'other', table: 'customers' },
    ];
    expect(dvtPostgresSourcePublications('transform-b', inputs, [BINDING, SECOND])).toEqual([
      BINDING,
    ]);
    expect(dvtPostgresSourcePublications('transform-a', inputs, [BINDING, SECOND])).toEqual([]);
  });
  it('retains the exact publication set for a governed connection', () => {
    const plugin = context([BINDING, SECOND]);
    expect(parse(plugin).pluginContexts['dvt-postgres']).toEqual(plugin);
  });

  it.each([
    ['no bindings', context([])],
    ['a duplicate target', context([BINDING, { ...SECOND, relation: BINDING.relation }])],
    ['a duplicate step', context([BINDING, { ...SECOND, stepId: BINDING.stepId }])],
    [
      'a duplicate token',
      context([BINDING, { ...SECOND, publicationToken: BINDING.publicationToken }]),
    ],
    ['a malformed digest', context([{ ...BINDING, workloadSha256: 'xyz' }])],
    ['an extra field', context([{ ...BINDING, sql: 'SELECT 1' }])],
    [
      'the retired pair',
      {
        ...CONNECTION,
        publicationToken: BINDING.publicationToken,
        expectedPredecessorToken: 'absent',
      },
    ],
    [
      'four publications',
      context(
        ['a', 'b', 'c', 'd'].map((id) => ({
          ...BINDING,
          stepId: id,
          relation: id,
          publicationToken: id.repeat(64),
        }))
      ),
    ],
  ] as const)('rejects %s', (_label, plugin) => {
    expect(() => parse(plugin)).toThrow(ContractValidationError);
  });

  it('does not expand the value domain of arbitrary plugins', () => {
    expect(() => parse(context([BINDING]), 'other')).toThrow(ContractValidationError);
  });
});
