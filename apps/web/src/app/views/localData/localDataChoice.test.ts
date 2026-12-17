import { describe, expect, it } from 'vitest';
import { captureChoice, submittedSearch } from './localDataChoice';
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
