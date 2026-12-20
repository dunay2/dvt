import { describe, expect, it } from 'vitest';

import {
  parsePostgresTransformSqlStructure,
  validatePostgresTransformSqlStructure,
} from '../../../src/application/services/postgresTransformSqlPolicy.js';

describe('validatePostgresTransformSqlStructure', () => {
  it('accepts one PostgreSQL SELECT statement', async () => {
    const result = await validatePostgresTransformSqlStructure(
      'select order_id, customer, amount from public.source_1'
    );

    expect(result).toMatchObject({ status: 'valid' });
    if (result.status === 'valid') {
      expect(result.canonicalSql).toBe(
        ['SELECT', '  order_id,', '  customer,', '  amount', 'FROM public.source_1'].join('\n')
      );
    }
  });

  it('accepts a SELECT statement introduced by a CTE', async () => {
    await expect(
      validatePostgresTransformSqlStructure(
        'with source_rows as (select * from public.source_1) select * from source_rows'
      )
    ).resolves.toMatchObject({ status: 'valid' });
  });

  it.each([
    ['select * from (select 1) q; delete from raw.client', 'multiple_statements'],
    ['create table bad (id int)', 'unsupported_statement'],
    ['with d as (delete from raw.client returning *) select * from d', 'unsupported_statement'],
    ['select client_id into bad from raw.client', 'unsupported_statement'],
    ['select client_id from raw.client for update', 'unsupported_statement'],
  ])('stops %s before an AST can enter presentation', async (sql, code) => {
    const result = await parsePostgresTransformSqlStructure(sql);
    expect(result).toMatchObject({ status: 'invalid', diagnostics: [{ code }] });
    expect(result).not.toHaveProperty('ast');
  });

  it('rejects more than one statement', async () => {
    await expect(
      validatePostgresTransformSqlStructure('select 1; select 2;')
    ).resolves.toMatchObject({
      status: 'invalid',
      diagnostics: [{ code: 'multiple_statements', source: 'policy' }],
    });
  });

  it('rejects statements outside the SQL-first SELECT policy', async () => {
    await expect(
      validatePostgresTransformSqlStructure('delete from public.source_1')
    ).resolves.toMatchObject({
      status: 'invalid',
      diagnostics: [{ code: 'unsupported_statement', source: 'policy' }],
    });
  });

  it('returns the PostgreSQL parser position for invalid syntax', async () => {
    const result = await validatePostgresTransformSqlStructure('select from ;');

    expect(result).toMatchObject({
      status: 'invalid',
      diagnostics: [{ code: 'syntax_error', source: 'parser' }],
    });
    if (result.status === 'invalid') {
      expect(result.diagnostics[0]?.startOffset).toBeGreaterThanOrEqual(0);
    }
  });
});
