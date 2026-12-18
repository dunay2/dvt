import { describe, expect, it } from 'vitest';
import type { SourceObject } from '@dvt/contracts';
import {
  filterSqlWorksheetProjections,
  readSqlWorksheetRelation,
  sqlWorksheetRelationColumns,
} from './sqlWorksheetSelect';

describe('worksheet SELECT assistance', () => {
  it('only recognizes a standalone qualified or quoted relation', () => {
    expect(readSqlWorksheetRelation(' Public . "Client""Orders" ; ')).toEqual({
      schema: 'public',
      name: 'Client"Orders',
      sql: '"public"."Client""Orders"',
    });
    expect(readSqlWorksheetRelation('"orders;by.day"')?.name).toBe('orders;by.day');
    for (const draft of ['SELECT', 'SELECT 1', 'raw.orders AS o', 'raw.orders; SELECT 1', '""']) {
      expect(readSqlWorksheetRelation(draft)).toBeNull();
    }
  });

  it('offers complete projection fragments and filters on keywords or real column names', () => {
    const columns = ['order_id', 'Country Code'];
    expect(filterSqlWorksheetProjections(columns, '').slice(0, 4)).toEqual([
      '*',
      '1',
      '"order_id"',
      'DISTINCT *',
    ]);
    expect(filterSqlWorksheetProjections(columns, 'select distinct country')).toEqual([
      'DISTINCT "Country Code"',
    ]);
    expect(filterSqlWorksheetProjections(columns, 'made_up')).toEqual([]);
  });

  it('uses only column metadata from the matching qualified relation and database', () => {
    const relation = readSqlWorksheetRelation('"raw"."orders"')!;
    const object = (
      catalog: string,
      schema: string,
      name: string
    ): Pick<SourceObject, 'locator' | 'columns'> => ({
      locator: { kind: 'relation' as const, catalog, schema, name, relationType: 'table' as const },
      columns: [{ name: `${schema}_id`, type: 'integer', nullable: false }],
    });
    const objects = [object('other', 'raw', 'orders'), object('db', 'public', 'orders')];
    expect(sqlWorksheetRelationColumns(relation, 'db', objects)).toBeUndefined();
    const empty = { ...object('db', 'raw', 'orders'), columns: [] };
    expect(sqlWorksheetRelationColumns(relation, 'db', [empty])).toEqual([]);
    expect(sqlWorksheetRelationColumns(relation, 'db', [{ locator: empty.locator }])).toEqual([]);
    expect(
      sqlWorksheetRelationColumns(relation, 'db', [...objects, object('db', 'raw', 'orders')])
    ).toEqual(['raw_id']);
    const unqualified = readSqlWorksheetRelation('"orders"')!;
    expect(sqlWorksheetRelationColumns(unqualified, 'db', objects)).toBeUndefined();
  });
});
