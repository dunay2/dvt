import { DatabaseError } from 'pg';
import { describe, expect, it, vi, type Mock } from 'vitest';

import { PostgresCanvasTransformDataSampleProbe } from '../../../src/infrastructure/postgres/PostgresCanvasTransformDataSampleProbe.js';

const warehouse = {
  type: 'postgres',
  credentialRef: 'postgres:local',
  database: 'orders',
} as const;

function harness(rows: readonly Readonly<Record<string, unknown>>[] = [{ order_id: 1 }]): Readonly<{
  probe: PostgresCanvasTransformDataSampleProbe;
  query: Mock<
    (sql: string) => Promise<{
      rows: readonly Readonly<Record<string, unknown>>[];
      fields: readonly { name: string; dataTypeID: number }[];
    }>
  >;
  connect: ReturnType<typeof vi.fn>;
  end: ReturnType<typeof vi.fn>;
  resolveCredential: ReturnType<typeof vi.fn>;
}> {
  const query = vi.fn(async (sql: string) => {
    if (sql === 'select current_database() as database')
      return { rows: [{ database: warehouse.database }], fields: [] };
    if (sql.startsWith('select * from (')) {
      return {
        rows,
        fields: [{ name: 'order_id', dataTypeID: 23 }],
      };
    }
    return { rows: [], fields: [] };
  });
  const connect = vi.fn(async () => undefined);
  const end = vi.fn(async () => undefined);
  const resolveCredential = vi.fn(async () => 'postgres://server-owned');
  const probe = new PostgresCanvasTransformDataSampleProbe({
    credentialResolver: { resolveCredential },
    now: () => new Date('2026-09-15T10:00:00.000Z'),
    createClient: () => ({ connect, query, end }) as never,
  });
  return { probe, query, connect, end, resolveCredential };
}

describe('PostgresCanvasTransformDataSampleProbe', () => {
  it('runs canonical SQL in a bounded read-only transaction', async () => {
    const { probe, query } = harness([{ order_id: 1 }, { order_id: 2 }, { order_id: 3 }]);

    await expect(
      probe.previewTransformRows({
        ...warehouse,
        sql: 'select order_id from raw.orders;',
        limit: 2,
      })
    ).resolves.toEqual({
      columns: [{ name: 'order_id', type: 'integer', nullable: true }],
      rows: [{ values: ['1'] }, { values: ['2'] }],
      truncated: true,
      queriedAt: '2026-09-15T10:00:00.000Z',
      navigation: 'bounded-first-page' as const,
    });
    expect(query.mock.calls).toEqual([
      ['begin transaction isolation level repeatable read read only'],
      ["set local statement_timeout = '3000ms'"],
      ['select current_database() as database'],
      [
        'select * from (\nselect order_id from raw.orders\n) as dvt_transform_preview limit $1',
        [3],
      ],
      ['commit'],
    ]);
  });

  it('rolls back before sampling when the credential opens a different database', async () => {
    const { probe, query, end } = harness();
    await expect(
      probe.previewTransformRows({ ...warehouse, database: 'other', sql: 'select 1', limit: 1 })
    ).rejects.toMatchObject({ reason: 'connection_mismatch' });
    expect(query.mock.calls.some(([sql]) => sql.startsWith('select * from ('))).toBe(false);
    expect(query).toHaveBeenCalledWith('rollback');
    expect(end).toHaveBeenCalledOnce();
  });

  it('repeats the admitted final order outside the sample subquery', async () => {
    const { probe, query } = harness();
    await probe.previewTransformRows({
      ...warehouse,
      sql: 'select id, amount from raw.orders order by amount desc nulls last, id asc',
      limit: 20,
      orderBy: [
        { name: 'amount', direction: 'DESC', nulls: 'LAST' },
        { name: 'id', direction: 'ASC', nulls: 'FIRST' },
      ],
    });
    expect(query.mock.calls[3]).toEqual([
      'select * from (\n' +
        'select id, amount from raw.orders order by amount desc nulls last, id asc\n' +
        ') as dvt_transform_preview order by "amount" DESC NULLS LAST, "id" ASC NULLS FIRST limit $1',
      [21],
    ]);
  });

  it('keeps the columns and LIVE sample metadata for a valid result with zero rows', async () => {
    const { probe } = harness([]);
    await expect(
      probe.previewTransformRows({
        ...warehouse,
        sql: 'select order_id from raw.orders except all select order_id from raw.orders',
        limit: 20,
      })
    ).resolves.toMatchObject({
      columns: [{ name: 'order_id', type: 'integer', nullable: true }],
      rows: [],
      truncated: false,
      queriedAt: '2026-09-15T10:00:00.000Z',
      navigation: 'bounded-first-page',
    });
  });

  it('quotes punctuation and embedded double quotes as a single projected column name', async () => {
    const { probe, query } = harness();
    await probe.previewTransformRows({
      ...warehouse,
      sql: 'select 1 as "Total; ""net"""',
      limit: 1,
      orderBy: [{ name: 'Total; "net"', direction: 'ASC', nulls: 'LAST' }],
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('order by "Total; ""net""" ASC NULLS LAST limit $1'),
      [2]
    );
  });

  it.each([
    { name: 'order_id', direction: 'SIDEWAYS', nulls: 'LAST' },
    { name: 'order_id', direction: 'ASC', nulls: 'MIDDLE' },
    { name: 'bad\u0000name', direction: 'ASC', nulls: 'LAST' },
  ])('rejects invalid projected ordering before sending a sample query: %j', async (key) => {
    const { probe, query } = harness();
    await expect(
      probe.previewTransformRows({
        ...warehouse,
        sql: 'select 1 as order_id',
        limit: 1,
        orderBy: [key as never],
      })
    ).rejects.toMatchObject({ reason: 'query_failed' });
    expect(query.mock.calls.filter(([sql]) => sql.startsWith('select * from ('))).toHaveLength(0);
  });

  it.each([
    ['populate_joinrel_with_paths', 'full_join_predicate_unsupported'],
    ['another_feature', 'query_failed'],
  ])('classifies the PostgreSQL 0A000 from %s as %s', async (routine, reason) => {
    const { probe, query } = harness();
    const cause = new DatabaseError('provider detail', 0, 'error');
    Object.assign(cause, { code: '0A000', file: 'joinrels.c', routine });
    query.mockRejectedValueOnce(cause);
    await expect(
      probe.previewTransformRows({
        ...warehouse,
        sql: 'select 1',
        limit: 1,
      })
    ).rejects.toMatchObject({ reason, sqlState: '0A000' });
  });

  it('classifies a value that PostgreSQL cannot interpret as the requested type', async () => {
    const { probe, query } = harness();
    const cause = new DatabaseError('private input value', 0, 'error');
    cause.code = '22P02';
    query.mockRejectedValueOnce(cause);
    await expect(
      probe.previewTransformRows({
        ...warehouse,
        sql: 'select client_id::integer from raw.client',
        limit: 1,
      })
    ).rejects.toMatchObject({ reason: 'invalid_text_representation', sqlState: '22P02' });
  });

  it.each([0, 0.1, '3 rows', Number.MAX_SAFE_INTEGER])(
    'rejects invalid limits before connecting: %j',
    async (limit) => {
      const { probe, connect } = harness();
      await expect(
        probe.previewTransformRows({
          ...warehouse,
          sql: 'select 1',
          limit: limit as number,
        })
      ).rejects.toMatchObject({ reason: 'connection_mismatch' });
      expect(connect).not.toHaveBeenCalled();
    }
  );

  it.each([
    { kind: 'postgres', code: '42703', expected: '42703' },
    { kind: 'postgres', code: 'invalid', expected: undefined },
    { kind: 'transport', code: 'EPIPE', expected: undefined },
  ])(
    'retains the internal $kind cause and exposes only a PostgreSQL SQLSTATE: $code',
    async ({ kind, code, expected }) => {
      const { probe, query, end } = harness();
      const detail = 'private database connection detail';
      const cause = kind === 'postgres' ? new DatabaseError(detail, 0, 'error') : new Error(detail);
      Object.assign(cause, { code });
      const currentQuery = query.getMockImplementation()!;
      query.mockImplementation(async (sql: string) => {
        if (sql.startsWith('select * from (')) throw cause;
        return currentQuery(sql);
      });

      const failed = probe.previewTransformRows({
        ...warehouse,
        sql: 'select order_id from raw.orders',
        limit: 20,
      });
      const error = await failed.catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(Error);
      expect(error).toHaveProperty('reason', 'query_failed');
      expect(error).toHaveProperty('cause', cause);
      expect(error).toHaveProperty('sqlState', expected);
      expect(String(error)).not.toContain(detail);
      expect(JSON.stringify(error)).not.toContain(detail);
      expect(query).toHaveBeenCalledWith('rollback');
      expect(end).toHaveBeenCalledOnce();
    }
  );
});
