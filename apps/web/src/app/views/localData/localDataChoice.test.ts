import { describe, expect, it } from 'vitest';
import { captureChoice, submittedSearch, sameSource, sourceLabel } from './localDataChoice';
import { localDataCopy } from './localDataCopy';

describe('selecting a relation for LOCAL', () => {
  const table = {
    kind: 'relation',
    catalog: 'db',
    schema: 'star',
    name: 'sales',
    relationType: 'table',
  } as const;
  it('identifies homonyms and refuses views', () => {
    expect(captureChoice(table, localDataCopy.es)).toEqual({
      label: 'star.sales · Tabla',
      eligible: true,
    });
    expect(
      captureChoice({ ...table, schema: 'raw', relationType: 'view' }, localDataCopy.es)
    ).toEqual({ label: 'raw.sales · Vista · solo LIVE', eligible: false });
  });
  it('retires old results while editing or clearing the query', () => {
    expect(submittedSearch('sales', 'sales')).toBe('sales');
    expect(submittedSearch('sale', 'sales')).toBe('');
    expect(submittedSearch('', 'sales')).toBe('');
  });
});

it('separates copies with matching row counts and different physical bindings', () => {
  const source = {
    schemaVersion: 'connected-source-ref.v1',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: 'warehouse',
      provider: 'postgres',
    },
    sourceObjectId: 'relation/qa/public/entero',
  } as const;
  expect(sameSource(source, source)).toBe(true);
  expect(sameSource(source, { ...source, sourceObjectId: 'relation/qa/public/prod' })).toBe(false);
  expect(sameSource(source, { ...source, sourceObjectId: 'relation/other/public/entero' })).toBe(
    false
  );
  expect(
    sameSource(source, {
      ...source,
      connectionRef: { ...source.connectionRef, connectionId: 'other' },
    })
  ).toBe(false);
  expect(sourceLabel(source)).toContain('qa.public.entero');
  expect(sourceLabel(source)).toContain('warehouse');
});

it.each([
  ['0', '0 filas', '0 rows'],
  ['1', '1 fila', '1 row'],
  ['2', '2 filas', '2 rows'],
  ['9007199254740993', '9.007.199.254.740.993 filas', '9,007,199,254,740,993 rows'],
])('labels the exact LOCAL row count %s in both languages', (count, es, en) => {
  expect(localDataCopy.es.rows(count)).toBe(es);
  expect(localDataCopy.en.rows(count)).toBe(en);
});
