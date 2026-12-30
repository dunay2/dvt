/** View projection eligibility follows observed dependencies even for unsupported native syntax. */
import { describe, expect, it } from 'vitest';

import { admitPostgresSqlPresentationViews } from '../../../src/application/services/admitPostgresSqlPresentationViews.js';

const clients = { schema: 'public', table: 'clientes' };
const base = { schema: 'raw', table: 'client' };
const columns = ['client_id', 'country'];
const view = {
  ...clients,
  dependencies: [base],
  sql: 'select client_id, country from raw.client where client_id is not null',
};
const evidence = {
  currentDatabase: 'warehouse',
  scalarSemantics: 'pg_catalog' as const,
  resolvedColumns: [
    { ...base, columns },
    { ...clients, columns },
  ],
};

describe('Opaque native view admission', () => {
  it('admits a whole direct projection/filter without requiring a rewrite of the view', async () => {
    expect(await admitPostgresSqlPresentationViews({ ...evidence, viewDefinitions: [view] })).toBe(
      'native'
    );
  });

  it.each([
    'select random() as value from raw.client',
    'select client_id from raw.client order by country',
    'select client_id from another.raw.client',
    'select missing from raw.client',
    'with x as (select client_id from raw.client) select client_id from x',
  ])('does not admit the unsupported view for native planning: %s', async (sql) => {
    expect(
      await admitPostgresSqlPresentationViews({ ...evidence, viewDefinitions: [{ ...view, sql }] })
    ).toBe('opaque');
  });

  it('rejects missing catalog evidence even when the definition is outside the profile', async () => {
    const incomplete = {
      ...view,
      dependencies: [{ schema: 'raw', table: 'missing' }],
      sql: 'select random()',
    };
    expect(
      await admitPostgresSqlPresentationViews({ ...evidence, viewDefinitions: [incomplete] })
    ).toBe('invalid');
    expect(
      await admitPostgresSqlPresentationViews({
        ...evidence,
        resolvedColumns: [{ ...base, columns }],
        viewDefinitions: [view],
      })
    ).toBe('invalid');
  });

  it('rejects both direct and indirect catalog cycles before inspecting SQL', async () => {
    const other = { ...base, dependencies: [clients], sql: 'select * from public.clientes' };
    for (const viewDefinitions of [
      [{ ...view, dependencies: [clients], sql: 'select client_id from public.clientes' }],
      [{ ...view, sql: 'select random() as id from raw.client' }, other],
    ]) {
      expect(await admitPostgresSqlPresentationViews({ ...evidence, viewDefinitions })).toBe(
        'invalid'
      );
    }
  });
});
